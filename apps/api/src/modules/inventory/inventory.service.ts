import { ConflictException, Injectable } from "@nestjs/common";
import { Prisma } from "../../infrastructure/prisma/generated/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { AuditService } from "../audit";
import { ProductsService } from "../products";
import { WarehousesService } from "../warehouses";
import type {
  CreateMovementInput,
  ListMovementsQuery,
  StockQuery,
} from "./dto/movement-input.dto";

const movementSelect = {
  id: true,
  productId: true,
  warehouseId: true,
  type: true,
  quantity: true,
  reason: true,
  actorId: true,
  createdAt: true,
} satisfies Prisma.InventoryMovementSelect;

export type MovementRow = Prisma.InventoryMovementGetPayload<{ select: typeof movementSelect }>;

export type StockRow = {
  productId: string;
  warehouseId: string;
  quantity: number;
};

/**
 * Aporte de un movimiento al saldo. IN y OUT guardan cantidad positiva; OUT resta.
 * ADJUSTMENT guarda ya el delta con signo.
 */
function signedQuantity(type: MovementRow["type"], quantity: number): number {
  if (type === "OUT") {
    return -quantity;
  }
  return quantity;
}

/**
 * Inventario sin columna de stock: el saldo es la suma firmada de los movimientos (ADR 014).
 * Las salidas se comprueban dentro de una transacción Serializable para que dos salidas
 * simultáneas no dejen el saldo por debajo de cero.
 */
@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly products: ProductsService,
    private readonly warehouses: WarehousesService,
  ) {}

  async listMovements(
    query: ListMovementsQuery,
  ): Promise<{ items: MovementRow[]; total: number }> {
    const where: Prisma.InventoryMovementWhereInput = {
      ...(query.productId ? { productId: query.productId } : {}),
      ...(query.warehouseId ? { warehouseId: query.warehouseId } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.inventoryMovement.findMany({
        where,
        select: movementSelect,
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.inventoryMovement.count({ where }),
    ]);
    return { items, total };
  }

  async getStock(query: StockQuery): Promise<StockRow[]> {
    const where: Prisma.InventoryMovementWhereInput = {
      ...(query.productId ? { productId: query.productId } : {}),
      ...(query.warehouseId ? { warehouseId: query.warehouseId } : {}),
    };
    const groups = await this.prisma.inventoryMovement.groupBy({
      by: ["productId", "warehouseId", "type"],
      where,
      _sum: { quantity: true },
    });
    const totals = new Map<string, StockRow>();
    for (const group of groups) {
      const key = `${group.productId}|${group.warehouseId}`;
      const current = totals.get(key) ?? {
        productId: group.productId,
        warehouseId: group.warehouseId,
        quantity: 0,
      };
      current.quantity += signedQuantity(group.type, group._sum.quantity ?? 0);
      totals.set(key, current);
    }
    return [...totals.values()].filter((row) => row.quantity !== 0);
  }

  async createMovement(input: CreateMovementInput, actorId: string): Promise<MovementRow> {
    const existing = await this.findByIdempotencyKey(input.idempotencyKey);
    if (existing) {
      return this.assertSameMovement(existing, input);
    }

    await this.products.getById(input.productId);
    await this.warehouses.ensureExists(input.warehouseId);

    try {
      const movement = await this.prisma.$transaction(
        async (tx) => {
          const delta = signedQuantity(input.type, input.quantity);
          if (delta < 0) {
            const balance = await this.balanceWithin(tx, input.productId, input.warehouseId);
            if (balance + delta < 0) {
              throw new ConflictException("Saldo insuficiente para registrar la salida");
            }
          }
          return tx.inventoryMovement.create({
            data: {
              productId: input.productId,
              warehouseId: input.warehouseId,
              type: input.type,
              quantity: input.quantity,
              reason: input.reason ?? null,
              actorId,
              idempotencyKey: input.idempotencyKey,
            },
            select: movementSelect,
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      await this.audit.record({
        actorId,
        action: "inventory.movement_created",
        entityType: "inventory_movement",
        entityId: movement.id,
        metadata: { type: movement.type, productId: movement.productId, warehouseId: movement.warehouseId },
      });
      return movement;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const replay = await this.findByIdempotencyKey(input.idempotencyKey);
        if (replay) {
          return this.assertSameMovement(replay, input);
        }
      }
      throw error;
    }
  }

  private async findByIdempotencyKey(key: string): Promise<MovementRow | null> {
    return this.prisma.inventoryMovement.findUnique({
      where: { idempotencyKey: key },
      select: movementSelect,
    });
  }

  /** Un reintento con la misma clave debe corresponder al mismo movimiento; si no, es un conflicto. */
  private assertSameMovement(existing: MovementRow, input: CreateMovementInput): MovementRow {
    if (
      existing.productId !== input.productId ||
      existing.warehouseId !== input.warehouseId ||
      existing.type !== input.type ||
      existing.quantity !== input.quantity
    ) {
      throw new ConflictException("La clave de idempotencia ya se usó con otros datos");
    }
    return existing;
  }

  private async balanceWithin(
    tx: Prisma.TransactionClient,
    productId: string,
    warehouseId: string,
  ): Promise<number> {
    const groups = await tx.inventoryMovement.groupBy({
      by: ["type"],
      where: { productId, warehouseId },
      _sum: { quantity: true },
    });
    return groups.reduce(
      (total, group) => total + signedQuantity(group.type, group._sum.quantity ?? 0),
      0,
    );
  }
}

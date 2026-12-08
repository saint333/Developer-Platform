import { ConflictException, Injectable } from "@nestjs/common";
import { Prisma } from "../../infrastructure/prisma/generated/client";
import { runSerializable, isSerializationFailure } from "../../infrastructure/prisma/serializable-transaction";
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

const movementWithKeySelect = {
  ...movementSelect,
  idempotencyKey: true,
} satisfies Prisma.InventoryMovementSelect;

type MovementWithKey = Prisma.InventoryMovementGetPayload<{ select: typeof movementWithKeySelect }>;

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
    organizationId: string,
    query: ListMovementsQuery,
  ): Promise<{ items: MovementRow[]; total: number }> {
    const where: Prisma.InventoryMovementWhereInput = {
      organizationId,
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

  async getStock(organizationId: string, query: StockQuery): Promise<StockRow[]> {
    const where: Prisma.InventoryMovementWhereInput = {
      organizationId,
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

  /** Totales del saldo vigente (solo filas distintas de cero), para el módulo de reportes. */
  async summary(
    organizationId: string,
  ): Promise<{ totalUnits: number; productCount: number; warehouseCount: number }> {
    const stock = await this.getStock(organizationId, {});
    return {
      totalUnits: stock.reduce((sum, row) => sum + row.quantity, 0),
      productCount: new Set(stock.map((row) => row.productId)).size,
      warehouseCount: new Set(stock.map((row) => row.warehouseId)).size,
    };
  }

  async createMovement(
    organizationId: string,
    input: CreateMovementInput,
    actorId: string,
  ): Promise<MovementRow> {
    const existing = await this.findByIdempotencyKey(organizationId, input.idempotencyKey);
    if (existing) {
      return this.assertSameMovement(existing, input);
    }

    await this.products.getById(organizationId, input.productId);
    await this.warehouses.ensureExists(organizationId, input.warehouseId);

    try {
      const movement = await runSerializable(this.prisma, async (tx) => {
        const delta = signedQuantity(input.type, input.quantity);
        if (delta < 0) {
          const balance = await this.balanceWithin(tx, organizationId, input.productId, input.warehouseId);
          if (balance + delta < 0) {
            throw new ConflictException("Saldo insuficiente para registrar la salida");
          }
        }
        const created = await tx.inventoryMovement.create({
          data: {
            organizationId,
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
        // Auditoría en la misma transacción: un movimiento nunca queda sin registro.
        await this.audit.record(
          {
            actorId,
            organizationId,
            action: "inventory.movement_created",
            entityType: "inventory_movement",
            entityId: created.id,
            metadata: { type: created.type, productId: created.productId, warehouseId: created.warehouseId },
          },
          tx,
        );
        return created;
      });
      return movement;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const replay = await this.findByIdempotencyKey(organizationId, input.idempotencyKey);
        if (replay) {
          return this.assertSameMovement(replay, input);
        }
      }
      throw this.toSerializationConflict(error);
    }
  }

  /**
   * Registra varios movimientos en una sola transacción. Lo usa Compras para que una
   * recepción sea atómica: o entran todas las líneas o ninguna (ADR 023).
   */
  async createMovementBatch(
    organizationId: string,
    inputs: CreateMovementInput[],
    actorId: string,
    external?: Prisma.TransactionClient,
  ): Promise<{ movements: MovementRow[]; replayed: boolean }> {
    if (inputs.length === 0) {
      return { movements: [], replayed: false };
    }
    const keys = inputs.map((input) => input.idempotencyKey);
    if (new Set(keys).size !== keys.length) {
      throw new ConflictException("Las claves de idempotencia deben ser únicas en el lote");
    }

    const existing = await this.findByIdempotencyKeys(organizationId, keys);
    if (existing.length > 0) {
      if (existing.length !== inputs.length) {
        throw new ConflictException("Parte de la operación ya se registró; repite el lote completo");
      }
      return { movements: this.replayBatch(existing, inputs), replayed: true };
    }

    for (const productId of new Set(inputs.map((input) => input.productId))) {
      await this.products.getById(organizationId, productId);
    }
    for (const warehouseId of new Set(inputs.map((input) => input.warehouseId))) {
      await this.warehouses.ensureExists(organizationId, warehouseId);
    }

    const write = async (tx: Prisma.TransactionClient): Promise<MovementRow[]> => {
      const created: MovementRow[] = [];
      for (const input of inputs) {
        const delta = signedQuantity(input.type, input.quantity);
        if (delta < 0) {
          const balance = await this.balanceWithin(tx, organizationId, input.productId, input.warehouseId);
          if (balance + delta < 0) {
            throw new ConflictException("Saldo insuficiente para registrar la salida");
          }
        }
        created.push(
          await tx.inventoryMovement.create({
            data: {
              organizationId,
              productId: input.productId,
              warehouseId: input.warehouseId,
              type: input.type,
              quantity: input.quantity,
              reason: input.reason ?? null,
              actorId,
              idempotencyKey: input.idempotencyKey,
            },
            select: movementSelect,
          }),
        );
      }
      return created;
    };

    try {
      // Con cliente externo, los movimientos entran en la transacción del llamador.
      const persist = async (tx: Prisma.TransactionClient): Promise<MovementRow[]> => {
        const rows = await write(tx);
        await this.audit.record(
          {
            actorId,
            organizationId,
            action: "inventory.movements_batch_created",
            entityType: "inventory_movement",
            entityId: rows[0]?.id ?? "batch",
            metadata: { count: rows.length, movementIds: rows.map((row) => row.id) },
          },
          tx,
        );
        return rows;
      };
      // Con cliente externo, movimientos y auditoría entran en la transacción del llamador.
      const movements = external ? await persist(external) : await runSerializable(this.prisma, persist);
      return { movements, replayed: false };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const replay = await this.findByIdempotencyKeys(organizationId, keys);
        if (replay.length === inputs.length) {
          return { movements: this.replayBatch(replay, inputs), replayed: true };
        }
      }
      throw this.toSerializationConflict(error);
    }
  }

  private async findByIdempotencyKeys(
    organizationId: string,
    keys: string[],
  ): Promise<MovementWithKey[]> {
    return this.prisma.inventoryMovement.findMany({
      where: { organizationId, idempotencyKey: { in: keys } },
      select: movementWithKeySelect,
    });
  }

  private replayBatch(existing: MovementWithKey[], inputs: CreateMovementInput[]): MovementRow[] {
    return inputs.map((input) => {
      const row = existing.find((candidate) => candidate.idempotencyKey === input.idempotencyKey);
      if (!row) {
        throw new ConflictException("Estado de idempotencia inconsistente para el lote");
      }
      return this.assertSameMovement(row, input);
    });
  }

  /**
   * Un P2034 que llega hasta aquí (cliente externo, o reintentos agotados) significa que otra
   * operación concurrente modificó el mismo saldo. Se devuelve 409 para que el cliente reintente.
   */
  private toSerializationConflict(error: unknown): unknown {
    if (isSerializationFailure(error)) {
      return new ConflictException("El saldo cambió por otra operación concurrente. Reintente la operación.");
    }
    return error;
  }

  private async findByIdempotencyKey(
    organizationId: string,
    key: string,
  ): Promise<MovementRow | null> {
    return this.prisma.inventoryMovement.findFirst({
      where: { organizationId, idempotencyKey: key },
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
    organizationId: string,
    productId: string,
    warehouseId: string,
  ): Promise<number> {
    const groups = await tx.inventoryMovement.groupBy({
      by: ["type"],
      where: { organizationId, productId, warehouseId },
      _sum: { quantity: true },
    });
    return groups.reduce(
      (total, group) => total + signedQuantity(group.type, group._sum.quantity ?? 0),
      0,
    );
  }
}

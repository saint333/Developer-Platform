import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "../../infrastructure/prisma/generated/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { AuditService } from "../audit";
import { InventoryService } from "../inventory";
import { ProductsService } from "../products";
import { SuppliersService } from "../suppliers";
import { WarehousesService } from "../warehouses";
import type {
  CreatePurchaseInput,
  ListPurchasesQuery,
  UpdatePurchaseInput,
} from "./dto/purchase-input.dto";

const purchaseSelect = {
  id: true,
  number: true,
  status: true,
  notes: true,
  receivedAt: true,
  createdAt: true,
  updatedAt: true,
  supplier: { select: { id: true, code: true, name: true } },
  warehouse: { select: { id: true, code: true, name: true } },
  lines: {
    select: {
      id: true,
      productId: true,
      quantity: true,
      unitCost: true,
      product: { select: { sku: true, name: true } },
    },
    orderBy: { id: "asc" as const },
  },
} satisfies Prisma.PurchaseSelect;

export type PurchaseRow = Prisma.PurchaseGetPayload<{ select: typeof purchaseSelect }>;

/**
 * Compras: borrador editable y recepción que genera una entrada de inventario por línea.
 * La recepción es idempotente por clave de movimiento derivada de compra y línea (ADR 023).
 */
@Injectable()
export class PurchasesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly suppliers: SuppliersService,
    private readonly warehouses: WarehousesService,
    private readonly products: ProductsService,
    private readonly inventory: InventoryService,
  ) {}

  async list(query: ListPurchasesQuery): Promise<{ items: PurchaseRow[]; total: number }> {
    const where: Prisma.PurchaseWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.supplierId ? { supplierId: query.supplierId } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.purchase.findMany({
        where,
        select: purchaseSelect,
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.purchase.count({ where }),
    ]);
    return { items, total };
  }

  /** Agregado de compras recibidas en el periodo; el reporte lo consume sin leer tablas ajenas. */
  async summary(
    from: Date,
    to: Date,
  ): Promise<{ count: number; units: number; cost: Prisma.Decimal }> {
    const purchases = await this.prisma.purchase.findMany({
      where: { status: "RECEIVED", receivedAt: { gte: from, lte: to } },
      select: { lines: { select: { quantity: true, unitCost: true } } },
    });
    return purchases.reduce(
      (acc, purchase) => {
        acc.count += 1;
        for (const line of purchase.lines) {
          acc.units += line.quantity;
          acc.cost = acc.cost.plus(line.unitCost.mul(line.quantity));
        }
        return acc;
      },
      { count: 0, units: 0, cost: new Prisma.Decimal(0) },
    );
  }

  async getById(id: string): Promise<PurchaseRow> {
    const purchase = await this.prisma.purchase.findUnique({
      where: { id },
      select: purchaseSelect,
    });
    if (!purchase) {
      throw new NotFoundException("Compra no encontrada");
    }
    return purchase;
  }

  async create(input: CreatePurchaseInput, actorId: string): Promise<PurchaseRow> {
    await this.validateReferences(input.supplierId, input.warehouseId, input.lines);
    try {
      const purchase = await this.prisma.purchase.create({
        data: {
          number: input.number,
          supplierId: input.supplierId,
          warehouseId: input.warehouseId,
          notes: input.notes ?? null,
          createdById: actorId,
          lines: {
            create: input.lines.map((line) => ({
              productId: line.productId,
              quantity: line.quantity,
              unitCost: new Prisma.Decimal(line.unitCost),
            })),
          },
        },
        select: purchaseSelect,
      });
      await this.audit.record({
        actorId,
        action: "purchase.created",
        entityType: "purchase",
        entityId: purchase.id,
      });
      return purchase;
    } catch (error) {
      throw mapUniqueNumber(error);
    }
  }

  async update(id: string, input: UpdatePurchaseInput, actorId: string): Promise<PurchaseRow> {
    const current = await this.getById(id);
    this.assertDraft(current);
    await this.validateReferences(
      input.supplierId ?? current.supplier.id,
      input.warehouseId ?? current.warehouse.id,
      input.lines,
    );
    const purchase = await this.prisma.purchase.update({
      where: { id },
      data: {
        supplierId: input.supplierId,
        warehouseId: input.warehouseId,
        notes: input.notes,
        ...(input.lines
          ? {
              lines: {
                deleteMany: {},
                create: input.lines.map((line) => ({
                  productId: line.productId,
                  quantity: line.quantity,
                  unitCost: new Prisma.Decimal(line.unitCost),
                })),
              },
            }
          : {}),
      },
      select: purchaseSelect,
    });
    await this.audit.record({
      actorId,
      action: "purchase.updated",
      entityType: "purchase",
      entityId: id,
      metadata: { fields: Object.keys(input) },
    });
    return purchase;
  }

  /** Recibe la compra: una entrada de inventario por línea, en lote atómico e idempotente. */
  async receive(id: string, actorId: string): Promise<PurchaseRow> {
    const purchase = await this.getById(id);
    if (purchase.status === "CANCELLED") {
      throw new ConflictException("Una compra cancelada no se puede recibir");
    }
    if (purchase.status === "RECEIVED") {
      return purchase;
    }
    // Entradas de stock y estado en una misma transacción: no puede quedar stock
    // recibido con la compra aún en borrador.
    const { result, received } = await this.prisma.$transaction(
      async (tx) => {
        const batch = await this.inventory.createMovementBatch(
          purchase.lines.map((line) => ({
            productId: line.productId,
            warehouseId: purchase.warehouse.id,
            type: "IN" as const,
            quantity: line.quantity,
            reason: `Compra ${purchase.number}`,
            idempotencyKey: `purchase:${purchase.id}:${line.id}`,
          })),
          actorId,
          tx,
        );
        const updated = await tx.purchase.update({
          where: { id },
          data: { status: "RECEIVED", receivedAt: new Date() },
          select: purchaseSelect,
        });
        return { result: batch, received: updated };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    await this.audit.record({
      actorId,
      action: "purchase.received",
      entityType: "purchase",
      entityId: id,
      metadata: { lines: result.movements.length, replayed: result.replayed },
    });
    return received;
  }

  async cancel(id: string, actorId: string): Promise<PurchaseRow> {
    const current = await this.getById(id);
    this.assertDraft(current);
    const purchase = await this.prisma.purchase.update({
      where: { id },
      data: { status: "CANCELLED" },
      select: purchaseSelect,
    });
    await this.audit.record({
      actorId,
      action: "purchase.cancelled",
      entityType: "purchase",
      entityId: id,
    });
    return purchase;
  }

  private assertDraft(purchase: PurchaseRow): void {
    if (purchase.status !== "DRAFT") {
      throw new ConflictException("Solo se pueden modificar compras en borrador");
    }
  }

  private async validateReferences(
    supplierId: string,
    warehouseId: string,
    lines: Array<{ productId: string }> | undefined,
  ): Promise<void> {
    await this.suppliers.getById(supplierId);
    await this.warehouses.ensureExists(warehouseId);
    for (const line of lines ?? []) {
      await this.products.getById(line.productId);
    }
  }
}

function mapUniqueNumber(error: unknown): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return new ConflictException("El número de compra ya existe");
  }
  return error;
}

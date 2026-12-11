import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "../../infrastructure/prisma/generated/client";
import { runSerializable } from "../../infrastructure/prisma/serializable-transaction";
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
 * Todas las operaciones se acotan a la organización (ADR 026).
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

  async list(
    organizationId: string,
    query: ListPurchasesQuery,
  ): Promise<{ items: PurchaseRow[]; total: number }> {
    const where: Prisma.PurchaseWhereInput = {
      organizationId,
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
    organizationId: string,
    from: Date,
    to: Date,
  ): Promise<{ count: number; units: number; cost: Prisma.Decimal }> {
    // Se leen las líneas directamente: leerlas anidadas desde purchase duplicaba filas con Prisma.
    const [count, lines] = await Promise.all([
      this.prisma.purchase.count({
        where: { organizationId, status: "RECEIVED", receivedAt: { gte: from, lte: to } },
      }),
      this.prisma.purchaseLine.findMany({
        where: {
          organizationId,
          purchase: { status: "RECEIVED", receivedAt: { gte: from, lte: to } },
        },
        select: { quantity: true, unitCost: true },
      }),
    ]);
    return lines.reduce(
      (acc, line) => {
        acc.units += line.quantity;
        acc.cost = acc.cost.plus(line.unitCost.mul(line.quantity));
        return acc;
      },
      { count, units: 0, cost: new Prisma.Decimal(0) },
    );
  }

  async getById(organizationId: string, id: string): Promise<PurchaseRow> {
    const purchase = await this.prisma.purchase.findFirst({
      where: { id, organizationId },
      select: purchaseSelect,
    });
    if (!purchase) {
      throw new NotFoundException("Compra no encontrada");
    }
    return purchase;
  }

  async create(
    organizationId: string,
    input: CreatePurchaseInput,
    actorId: string,
  ): Promise<PurchaseRow> {
    await this.validateReferences(organizationId, input.supplierId, input.warehouseId, input.lines);
    try {
      const purchase = await this.prisma.purchase.create({
        data: {
          organizationId,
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
        organizationId,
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

  async update(
    organizationId: string,
    id: string,
    input: UpdatePurchaseInput,
    actorId: string,
  ): Promise<PurchaseRow> {
    // Solo se validan referencias que el cliente envía: las que se conservan ya existen.
    await this.validateReferences(
      organizationId,
      input.supplierId,
      input.warehouseId,
      input.lines,
    );

    return runSerializable(this.prisma, async (tx) => {
      // El cambio de estado y la edición compiten por la misma fila. `updateMany` condicionado
      // por DRAFT es la reclamación: si la compra se recibió/canceló en paralelo, no cambia nada
      // y no se reemplazan líneas de un documento que ya no es editable.
      const claimed = await tx.purchase.updateMany({
        where: { id, organizationId, status: "DRAFT" },
        data: {
          updatedAt: new Date(),
          ...(input.supplierId ? { supplierId: input.supplierId } : {}),
          ...(input.warehouseId ? { warehouseId: input.warehouseId } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
      });
      if (claimed.count === 0) {
        const exists = await tx.purchase.findFirst({
          where: { id, organizationId },
          select: { id: true },
        });
        if (!exists) {
          throw new NotFoundException("Compra no encontrada");
        }
        throw new ConflictException("Solo se pueden modificar compras en borrador");
      }

      if (input.lines) {
        await tx.purchaseLine.deleteMany({ where: { organizationId, purchaseId: id } });
        await tx.purchaseLine.createMany({
          data: input.lines.map((line) => ({
            organizationId,
            purchaseId: id,
            productId: line.productId,
            quantity: line.quantity,
            unitCost: new Prisma.Decimal(line.unitCost),
          })),
        });
      }

      const purchase = await tx.purchase.findFirstOrThrow({
        where: { id, organizationId },
        select: purchaseSelect,
      });
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: "purchase.updated",
          entityType: "purchase",
          entityId: id,
          metadata: { fields: Object.keys(input) },
        },
        tx,
      );
      return purchase;
    });
  }

  /** Recibe la compra: una entrada de inventario por línea, en lote atómico e idempotente. */
  async receive(organizationId: string, id: string, actorId: string): Promise<PurchaseRow> {
    // Todo se lee y se escribe dentro de la misma transacción Serializable: líneas, almacén,
    // estado, movimientos y auditoría pertenecen a una única visión del documento (AUD-007).
    return runSerializable(this.prisma, async (tx) => {
      const claimed = await tx.purchase.updateMany({
        where: { id, organizationId, status: "DRAFT" },
        data: { status: "RECEIVED", receivedAt: new Date() },
      });
      if (claimed.count === 0) {
        // Lectura posterior dentro de la transacción: distingue "ya recibida" de "cancelada" y de
        // una compra de otra organización, que no debe revelarse.
        const latest = await tx.purchase.findFirst({
          where: { id, organizationId },
          select: purchaseSelect,
        });
        if (!latest) throw new NotFoundException("Compra no encontrada");
        if (latest.status === "RECEIVED") return latest;
        throw new ConflictException("Una compra cancelada no se puede recibir");
      }

      // La fila ya está reclamada: una edición o cancelación concurrente espera y, al reintentar,
      // encuentra el estado RECEIVED. Las líneas leídas aquí son las definitivas de la recepción.
      const purchase = await tx.purchase.findFirstOrThrow({
        where: { id, organizationId },
        select: purchaseSelect,
      });
      await this.inventory.createMovementBatch(
        organizationId,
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
      const received = await tx.purchase.findFirstOrThrow({
        where: { id, organizationId },
        select: purchaseSelect,
      });
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: "purchase.received",
          entityType: "purchase",
          entityId: id,
          metadata: { lines: purchase.lines.length },
        },
        tx,
      );
      return received;
    });
  }

  /**
   * Cancela solo un borrador. El cambio es condicional (`status = DRAFT`) para que una cancelación
   * concurrente con una recepción no pueda cancelar una compra ya recibida.
   */
  async cancel(organizationId: string, id: string, actorId: string): Promise<PurchaseRow> {
    return runSerializable(this.prisma, async (tx) => {
      const changed = await tx.purchase.updateMany({
        where: { id, organizationId, status: "DRAFT" },
        data: { status: "CANCELLED" },
      });
      if (changed.count === 0) {
        const latest = await tx.purchase.findFirst({
          where: { id, organizationId },
          select: purchaseSelect,
        });
        if (!latest) throw new NotFoundException("Compra no encontrada");
        this.assertDraft(latest);
        throw new ConflictException("Solo se pueden modificar compras en borrador");
      }
      const cancelled = await tx.purchase.findFirstOrThrow({
        where: { id, organizationId },
        select: purchaseSelect,
      });
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: "purchase.cancelled",
          entityType: "purchase",
          entityId: id,
        },
        tx,
      );
      return cancelled;
    });
  }

  private assertDraft(purchase: PurchaseRow): void {
    if (purchase.status !== "DRAFT") {
      throw new ConflictException("Solo se pueden modificar compras en borrador");
    }
  }

  private async validateReferences(
    organizationId: string,
    supplierId: string | undefined,
    warehouseId: string | undefined,
    lines: Array<{ productId: string }> | undefined,
  ): Promise<void> {
    if (supplierId) {
      await this.suppliers.getById(organizationId, supplierId);
    }
    if (warehouseId) {
      await this.warehouses.ensureExists(organizationId, warehouseId);
    }
    for (const line of lines ?? []) {
      await this.products.getById(organizationId, line.productId);
    }
  }
}

function mapUniqueNumber(error: unknown): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return new ConflictException("El número de compra ya existe");
  }
  return error;
}

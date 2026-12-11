import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "../../infrastructure/prisma/generated/client";
import { runSerializable } from "../../infrastructure/prisma/serializable-transaction";
import { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { AuditService } from "../audit";
import { CustomersService } from "../customers";
import { InventoryService } from "../inventory";
import { ProductsService } from "../products";
import { WarehousesService } from "../warehouses";
import type { CreateSaleInput, ListSalesQuery, UpdateSaleInput } from "./dto/sale-input.dto";

const saleSelect = {
  id: true,
  number: true,
  status: true,
  notes: true,
  confirmedAt: true,
  createdAt: true,
  updatedAt: true,
  customer: { select: { id: true, code: true, name: true } },
  warehouse: { select: { id: true, code: true, name: true } },
  lines: {
    select: {
      id: true,
      productId: true,
      quantity: true,
      unitPrice: true,
      product: { select: { sku: true, name: true } },
    },
    orderBy: { id: "asc" as const },
  },
} satisfies Prisma.SaleSelect;

export type SaleRow = Prisma.SaleGetPayload<{ select: typeof saleSelect }>;

/**
 * Ventas: borrador editable y confirmación que descuenta inventario con una salida por línea.
 * La confirmación es idempotente por clave de movimiento derivada de venta y línea (ADR 024).
 * Todas las operaciones se acotan a la organización (ADR 026).
 */
@Injectable()
export class SalesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly customers: CustomersService,
    private readonly warehouses: WarehousesService,
    private readonly products: ProductsService,
    private readonly inventory: InventoryService,
  ) {}

  async list(
    organizationId: string,
    query: ListSalesQuery,
  ): Promise<{ items: SaleRow[]; total: number }> {
    const where: Prisma.SaleWhereInput = {
      organizationId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.customerId ? { customerId: query.customerId } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.sale.findMany({
        where,
        select: saleSelect,
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.sale.count({ where }),
    ]);
    return { items, total };
  }

  /** Agregado de ventas confirmadas en el periodo; el reporte lo consume sin leer tablas ajenas. */
  async summary(
    organizationId: string,
    from: Date,
    to: Date,
  ): Promise<{ count: number; units: number; revenue: Prisma.Decimal }> {
    // Se leen las líneas directamente: leerlas anidadas desde sale duplicaba filas con Prisma.
    const [count, lines] = await Promise.all([
      this.prisma.sale.count({
        where: { organizationId, status: "CONFIRMED", confirmedAt: { gte: from, lte: to } },
      }),
      this.prisma.saleLine.findMany({
        where: {
          organizationId,
          sale: { status: "CONFIRMED", confirmedAt: { gte: from, lte: to } },
        },
        select: { quantity: true, unitPrice: true },
      }),
    ]);
    return lines.reduce(
      (acc, line) => {
        acc.units += line.quantity;
        acc.revenue = acc.revenue.plus(line.unitPrice.mul(line.quantity));
        return acc;
      },
      { count, units: 0, revenue: new Prisma.Decimal(0) },
    );
  }

  async getById(organizationId: string, id: string): Promise<SaleRow> {
    const sale = await this.prisma.sale.findFirst({
      where: { id, organizationId },
      select: saleSelect,
    });
    if (!sale) {
      throw new NotFoundException("Venta no encontrada");
    }
    return sale;
  }

  async create(organizationId: string, input: CreateSaleInput, actorId: string): Promise<SaleRow> {
    await this.validateReferences(
      organizationId,
      input.customerId ?? null,
      input.warehouseId,
      input.lines,
    );
    try {
      const sale = await this.prisma.sale.create({
        data: {
          organizationId,
          number: input.number,
          customerId: input.customerId ?? null,
          warehouseId: input.warehouseId,
          notes: input.notes ?? null,
          createdById: actorId,
          lines: {
            create: input.lines.map((line) => ({
              productId: line.productId,
              quantity: line.quantity,
              unitPrice: new Prisma.Decimal(line.unitPrice),
            })),
          },
        },
        select: saleSelect,
      });
      await this.audit.record({
        organizationId,
        actorId,
        action: "sale.created",
        entityType: "sale",
        entityId: sale.id,
      });
      return sale;
    } catch (error) {
      throw mapUniqueNumber(error);
    }
  }

  async update(
    organizationId: string,
    id: string,
    input: UpdateSaleInput,
    actorId: string,
  ): Promise<SaleRow> {
    // Solo se validan referencias que el cliente envía: las que se conservan ya existen.
    if (input.customerId) {
      await this.customers.getById(organizationId, input.customerId);
    }
    if (input.warehouseId) {
      await this.warehouses.ensureExists(organizationId, input.warehouseId);
    }
    for (const line of input.lines ?? []) {
      await this.products.getById(organizationId, line.productId);
    }

    return runSerializable(this.prisma, async (tx) => {
      // Reclamación condicionada por DRAFT: una confirmación o cancelación concurrente gana la
      // fila y esta edición no reemplaza las líneas de un documento ya no editable (AUD-007).
      const claimed = await tx.sale.updateMany({
        where: { id, organizationId, status: "DRAFT" },
        data: {
          updatedAt: new Date(),
          ...(input.customerId !== undefined ? { customerId: input.customerId } : {}),
          ...(input.warehouseId ? { warehouseId: input.warehouseId } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
      });
      if (claimed.count === 0) {
        const exists = await tx.sale.findFirst({
          where: { id, organizationId },
          select: { id: true },
        });
        if (!exists) {
          throw new NotFoundException("Venta no encontrada");
        }
        throw new ConflictException("Solo se pueden modificar ventas en borrador");
      }

      if (input.lines) {
        await tx.saleLine.deleteMany({ where: { organizationId, saleId: id } });
        await tx.saleLine.createMany({
          data: input.lines.map((line) => ({
            organizationId,
            saleId: id,
            productId: line.productId,
            quantity: line.quantity,
            unitPrice: new Prisma.Decimal(line.unitPrice),
          })),
        });
      }

      const sale = await tx.sale.findFirstOrThrow({
        where: { id, organizationId },
        select: saleSelect,
      });
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: "sale.updated",
          entityType: "sale",
          entityId: id,
          metadata: { fields: Object.keys(input) },
        },
        tx,
      );
      return sale;
    });
  }

  /** Confirma la venta: una salida de inventario por línea, en lote atómico e idempotente. */
  async confirm(organizationId: string, id: string, actorId: string): Promise<SaleRow> {
    // Todo se lee y se escribe dentro de la misma transacción Serializable: líneas, almacén,
    // estado, movimientos y auditoría pertenecen a una única visión del documento (AUD-007).
    return runSerializable(this.prisma, async (tx) => {
      const claimed = await tx.sale.updateMany({
        where: { id, organizationId, status: "DRAFT" },
        data: { status: "CONFIRMED", confirmedAt: new Date() },
      });
      if (claimed.count === 0) {
        // Lectura dentro de la transacción: distingue "ya confirmada" de "cancelada" y de
        // una venta de otra organización, que no debe revelarse.
        const latest = await tx.sale.findFirst({
          where: { id, organizationId },
          select: saleSelect,
        });
        if (!latest) throw new NotFoundException("Venta no encontrada");
        if (latest.status === "CONFIRMED") return latest;
        throw new ConflictException("Una venta cancelada no se puede confirmar");
      }

      // La fila ya está reclamada: una edición o cancelación concurrente espera y, al reintentar,
      // encuentra el estado CONFIRMED. Las líneas leídas aquí son las definitivas de la venta.
      const sale = await tx.sale.findFirstOrThrow({
        where: { id, organizationId },
        select: saleSelect,
      });
      await this.inventory.createMovementBatch(
        organizationId,
        sale.lines.map((line) => ({
          productId: line.productId,
          warehouseId: sale.warehouse.id,
          type: "OUT" as const,
          quantity: line.quantity,
          reason: `Venta ${sale.number}`,
          idempotencyKey: `sale:${sale.id}:${line.id}`,
        })),
        actorId,
        tx,
      );
      const confirmed = await tx.sale.findFirstOrThrow({
        where: { id, organizationId },
        select: saleSelect,
      });
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: "sale.confirmed",
          entityType: "sale",
          entityId: id,
          metadata: { lines: sale.lines.length },
        },
        tx,
      );
      return confirmed;
    });
  }

  /**
   * Cancela solo un borrador. El cambio es condicional (`status = DRAFT`) para que una cancelación
   * concurrente con una confirmación no pueda cancelar una venta ya confirmada.
   */
  async cancel(organizationId: string, id: string, actorId: string): Promise<SaleRow> {
    return runSerializable(this.prisma, async (tx) => {
      const changed = await tx.sale.updateMany({
        where: { id, organizationId, status: "DRAFT" },
        data: { status: "CANCELLED" },
      });
      if (changed.count === 0) {
        const latest = await tx.sale.findFirst({
          where: { id, organizationId },
          select: saleSelect,
        });
        if (!latest) throw new NotFoundException("Venta no encontrada");
        this.assertDraft(latest);
        throw new ConflictException("Solo se pueden modificar ventas en borrador");
      }
      const cancelled = await tx.sale.findFirstOrThrow({
        where: { id, organizationId },
        select: saleSelect,
      });
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: "sale.cancelled",
          entityType: "sale",
          entityId: id,
        },
        tx,
      );
      return cancelled;
    });
  }

  private assertDraft(sale: SaleRow): void {
    if (sale.status !== "DRAFT") {
      throw new ConflictException("Solo se pueden modificar ventas en borrador");
    }
  }

  private async validateReferences(
    organizationId: string,
    customerId: string | null,
    warehouseId: string,
    lines: Array<{ productId: string }> | undefined,
  ): Promise<void> {
    if (customerId) {
      await this.customers.getById(organizationId, customerId);
    }
    await this.warehouses.ensureExists(organizationId, warehouseId);
    for (const line of lines ?? []) {
      await this.products.getById(organizationId, line.productId);
    }
  }
}

function mapUniqueNumber(error: unknown): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return new ConflictException("El número de venta ya existe");
  }
  return error;
}

import { ConflictException, NotFoundException } from "@nestjs/common";
import type { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { Prisma } from "../../infrastructure/prisma/generated/client";
import type { AuditService } from "../audit";
import type { CustomersService } from "../customers";
import type { InventoryService } from "../inventory";
import type { ProductsService } from "../products";
import type { WarehousesService } from "../warehouses";
import { createSaleSchema, updateSaleSchema } from "./dto/sale-input.dto";
import { SalesService } from "./sales.service";

const ORG = "org-1";

describe("SalesService", () => {
  const draft = {
    id: "sa1",
    number: "VTA-0001",
    status: "DRAFT" as const,
    notes: null,
    confirmedAt: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    customer: { id: "c1", code: "CLI-001", name: "Cliente" },
    warehouse: { id: "w1", code: "ALM-01", name: "Central" },
    lines: [
      {
        id: "l1",
        productId: "p1",
        quantity: 2,
        unitPrice: new Prisma.Decimal("19.90"),
        product: { sku: "CAM-001", name: "Camiseta" },
      },
    ],
  };
  const input = {
    number: "VTA-0001",
    customerId: "c1",
    warehouseId: "w1",
    lines: [{ productId: "p1", quantity: 2, unitPrice: 19.9 }],
  };

  function build() {
    const client = {
      sale: {
        findMany: jest.fn().mockResolvedValue([draft]),
        count: jest.fn().mockResolvedValue(1),
        findFirst: jest.fn().mockResolvedValue(draft),
        findFirstOrThrow: jest.fn().mockResolvedValue(draft),
        create: jest.fn().mockResolvedValue(draft),
        update: jest.fn().mockResolvedValue(draft),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      saleLine: {
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const prisma = {
      ...client,
      $transaction: jest.fn((arg: unknown) =>
        typeof arg === "function"
          ? Promise.resolve((arg as (tx: typeof client) => Promise<unknown>)(client))
          : Promise.resolve([[draft], 1]),
      ),
    };
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    const customers = { getById: jest.fn().mockResolvedValue(draft.customer) };
    const warehouses = { ensureExists: jest.fn().mockResolvedValue(undefined) };
    const products = { getById: jest.fn().mockResolvedValue({ id: "p1" }) };
    const inventory = {
      createMovementBatch: jest.fn().mockResolvedValue({
        movements: [{ id: "m1" }],
        replayed: false,
      }),
    };
    const service = new SalesService(
      prisma as unknown as PrismaService,
      audit as unknown as AuditService,
      customers as unknown as CustomersService,
      warehouses as unknown as WarehousesService,
      products as unknown as ProductsService,
      inventory as unknown as InventoryService,
    );
    return { service, prisma, audit, customers, warehouses, products, inventory };
  }

  it("crea la venta validando referencias de la organización y audita", async () => {
    const { service, prisma, customers, warehouses, products, audit } = build();
    await service.create(ORG, input, "seller");
    expect(customers.getById).toHaveBeenCalledWith(ORG, "c1");
    expect(warehouses.ensureExists).toHaveBeenCalledWith(ORG, "w1");
    expect(products.getById).toHaveBeenCalledWith(ORG, "p1");
    expect(prisma.sale.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: ORG,
          number: "VTA-0001",
          createdById: "seller",
          lines: {
            create: [
              { productId: "p1", quantity: 2, unitPrice: new Prisma.Decimal(19.9) },
            ],
          },
        }) as unknown,
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "sale.created", organizationId: ORG }),
    );
  });

  it("permite ventas sin cliente", async () => {
    const { service, prisma, customers } = build();
    await service.create(ORG, { ...input, customerId: null }, "seller");
    expect(customers.getById).not.toHaveBeenCalled();
    expect(prisma.sale.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ customerId: null }) as unknown,
      }),
    );
  });

  it("traduce el número duplicado a 409", async () => {
    const { service, prisma } = build();
    prisma.sale.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint", {
        code: "P2002",
        clientVersion: "test",
      }),
    );
    await expect(service.create(ORG, input, "seller")).rejects.toBeInstanceOf(ConflictException);
  });

  it("rechaza editar una venta que no está en borrador", async () => {
    const { service, prisma } = build();
    prisma.sale.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.update(ORG, "sa1", { notes: "x" }, "seller")).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(prisma.saleLine.deleteMany).not.toHaveBeenCalled();
  });

  it("reemplaza las líneas de un borrador solo tras reclamarlo con estado DRAFT", async () => {
    const { service, prisma, audit } = build();
    await service.update(
      ORG,
      "sa1",
      { lines: [{ productId: "p2", quantity: 1, unitPrice: 5 }] },
      "seller",
    );
    expect(prisma.sale.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "sa1", organizationId: ORG, status: "DRAFT" },
      }),
    );
    expect(prisma.saleLine.deleteMany).toHaveBeenCalledWith({
      where: { organizationId: ORG, saleId: "sa1" },
    });
    expect(prisma.saleLine.createMany).toHaveBeenCalledWith({
      data: [
        {
          organizationId: ORG,
          saleId: "sa1",
          productId: "p2",
          quantity: 1,
          unitPrice: new Prisma.Decimal(5),
        },
      ],
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "sale.updated", organizationId: ORG }),
      expect.anything(),
    );
  });

  it("confirma la venta con una salida de inventario por línea", async () => {
    const { service, prisma, inventory, audit } = build();
    prisma.sale.findFirst.mockResolvedValue({ ...draft, status: "CONFIRMED" });
    await service.confirm(ORG, "sa1", "seller");
    expect(inventory.createMovementBatch).toHaveBeenCalledWith(
      ORG,
      [
        {
          productId: "p1",
          warehouseId: "w1",
          type: "OUT",
          quantity: 2,
          reason: "Venta VTA-0001",
          idempotencyKey: "sale:sa1:l1",
        },
      ],
      "seller",
      // El lote recibe el cliente de la transacción compartida con la venta.
      expect.objectContaining({ sale: expect.any(Object) as unknown }),
    );
    expect(prisma.sale.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "sa1", organizationId: ORG, status: "DRAFT" },
        data: expect.objectContaining({ status: "CONFIRMED" }) as unknown,
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "sale.confirmed", organizationId: ORG }),
      expect.objectContaining({ sale: expect.any(Object) as unknown }),
    );
  });

  it("no confirma dos veces ni deja confirmar una venta cancelada", async () => {
    const { service, prisma, inventory } = build();
    prisma.sale.updateMany.mockResolvedValue({ count: 0 });
    prisma.sale.findFirst.mockResolvedValue({ ...draft, status: "CONFIRMED" });
    await service.confirm(ORG, "sa1", "seller");
    expect(inventory.createMovementBatch).not.toHaveBeenCalled();
    prisma.sale.findFirst.mockResolvedValue({ ...draft, status: "CANCELLED" });
    await expect(service.confirm(ORG, "sa1", "seller")).rejects.toBeInstanceOf(ConflictException);
  });

  it("si otra operación ganó la carrera, no confirma y no genera salidas", async () => {
    const { service, prisma, inventory } = build();
    prisma.sale.updateMany.mockResolvedValue({ count: 0 });
    prisma.sale.findFirst.mockResolvedValue({ ...draft, status: "CANCELLED" });
    await expect(service.confirm(ORG, "sa1", "seller")).rejects.toBeInstanceOf(ConflictException);
    expect(inventory.createMovementBatch).not.toHaveBeenCalled();
  });

  it("propaga el rechazo de inventario cuando no hay saldo", async () => {
    const { service, prisma, inventory } = build();
    inventory.createMovementBatch.mockRejectedValue(
      new ConflictException("Saldo insuficiente para registrar la salida"),
    );
    await expect(service.confirm(ORG, "sa1", "seller")).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.sale.updateMany).toHaveBeenCalledTimes(1);
  });

  it("solo cancela borradores", async () => {
    const { service, prisma } = build();
    prisma.sale.findFirst.mockResolvedValue(draft);
    await service.cancel(ORG, "sa1", "seller");
    expect(prisma.sale.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "sa1", organizationId: ORG, status: "DRAFT" },
        data: { status: "CANCELLED" },
      }),
    );
    prisma.sale.updateMany.mockResolvedValue({ count: 0 });
    prisma.sale.findFirst.mockResolvedValue({ ...draft, status: "CONFIRMED" });
    await expect(service.cancel(ORG, "sa1", "seller")).rejects.toBeInstanceOf(ConflictException);
  });

  it("responde 404 si la venta no existe en la organización", async () => {
    const { service, prisma } = build();
    prisma.sale.findFirst.mockResolvedValue(null);
    await expect(service.getById(ORG, "nope")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("valida líneas, cantidades y productos repetidos", () => {
    const base = { number: "VTA-0002", warehouseId: "w1" };
    expect(createSaleSchema.safeParse({ ...base, lines: [] }).success).toBe(false);
    expect(
      createSaleSchema.safeParse({
        ...base,
        lines: [{ productId: "00000000-0000-4000-8000-000000000001", quantity: 0, unitPrice: 1 }],
      }).success,
    ).toBe(false);
    expect(
      createSaleSchema.safeParse({
        ...base,
        lines: [
          { productId: "00000000-0000-4000-8000-000000000001", quantity: 1, unitPrice: 1 },
          { productId: "00000000-0000-4000-8000-000000000001", quantity: 2, unitPrice: 1 },
        ],
      }).success,
    ).toBe(false);
    expect(updateSaleSchema.safeParse({}).success).toBe(false);
  });
});

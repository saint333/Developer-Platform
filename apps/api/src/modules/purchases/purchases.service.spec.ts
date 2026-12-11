import { ConflictException, NotFoundException } from "@nestjs/common";
import type { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { Prisma } from "../../infrastructure/prisma/generated/client";
import type { AuditService } from "../audit";
import type { InventoryService } from "../inventory";
import type { ProductsService } from "../products";
import type { SuppliersService } from "../suppliers";
import type { WarehousesService } from "../warehouses";
import { createPurchaseSchema, updatePurchaseSchema } from "./dto/purchase-input.dto";
import { PurchasesService } from "./purchases.service";

const ORG = "org-1";

describe("PurchasesService", () => {
  const draft = {
    id: "pu1",
    number: "CMP-0001",
    status: "DRAFT" as const,
    notes: null,
    receivedAt: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    supplier: { id: "s1", code: "PROV-001", name: "Suministros" },
    warehouse: { id: "w1", code: "ALM-01", name: "Central" },
    lines: [
      {
        id: "l1",
        productId: "p1",
        quantity: 10,
        unitCost: new Prisma.Decimal("9.50"),
        product: { sku: "CAM-001", name: "Camiseta" },
      },
    ],
  };
  const input = {
    number: "CMP-0001",
    supplierId: "s1",
    warehouseId: "w1",
    lines: [{ productId: "p1", quantity: 10, unitCost: 9.5 }],
  };

  function build() {
    const client = {
      purchase: {
        findMany: jest.fn().mockResolvedValue([draft]),
        count: jest.fn().mockResolvedValue(1),
        findFirst: jest.fn().mockResolvedValue(draft),
        findFirstOrThrow: jest.fn().mockResolvedValue(draft),
        findUniqueOrThrow: jest.fn().mockResolvedValue(draft),
        create: jest.fn().mockResolvedValue(draft),
        update: jest.fn().mockResolvedValue(draft),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      purchaseLine: {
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
    const suppliers = { getById: jest.fn().mockResolvedValue(draft.supplier) };
    const warehouses = { ensureExists: jest.fn().mockResolvedValue(undefined) };
    const products = { getById: jest.fn().mockResolvedValue({ id: "p1" }) };
    const inventory = {
      createMovementBatch: jest.fn().mockResolvedValue({
        movements: [{ id: "m1" }],
        replayed: false,
      }),
    };
    const service = new PurchasesService(
      prisma as unknown as PrismaService,
      audit as unknown as AuditService,
      suppliers as unknown as SuppliersService,
      warehouses as unknown as WarehousesService,
      products as unknown as ProductsService,
      inventory as unknown as InventoryService,
    );
    return { service, prisma, audit, suppliers, warehouses, products, inventory };
  }

  it("crea la compra validando referencias de la organización y audita", async () => {
    const { service, prisma, suppliers, warehouses, products, audit } = build();
    await service.create(ORG, input, "admin");
    expect(suppliers.getById).toHaveBeenCalledWith(ORG, "s1");
    expect(warehouses.ensureExists).toHaveBeenCalledWith(ORG, "w1");
    expect(products.getById).toHaveBeenCalledWith(ORG, "p1");
    expect(prisma.purchase.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: ORG,
          number: "CMP-0001",
          createdById: "admin",
          lines: {
            create: [
              { productId: "p1", quantity: 10, unitCost: new Prisma.Decimal(9.5) },
            ],
          },
        }) as unknown,
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "purchase.created", organizationId: ORG }),
    );
  });

  it("traduce el número duplicado a 409", async () => {
    const { service, prisma } = build();
    prisma.purchase.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint", {
        code: "P2002",
        clientVersion: "test",
      }),
    );
    await expect(service.create(ORG, input, "admin")).rejects.toBeInstanceOf(ConflictException);
  });

  it("rechaza editar una compra que no está en borrador", async () => {
    const { service, prisma } = build();
    prisma.purchase.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.update(ORG, "pu1", { notes: "x" }, "admin")).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(prisma.purchaseLine.deleteMany).not.toHaveBeenCalled();
  });

  it("reemplaza las líneas de un borrador solo tras reclamarlo con estado DRAFT", async () => {
    const { service, prisma, audit } = build();
    await service.update(
      ORG,
      "pu1",
      { lines: [{ productId: "p2", quantity: 2, unitCost: 3 }] },
      "admin",
    );
    expect(prisma.purchase.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "pu1", organizationId: ORG, status: "DRAFT" },
      }),
    );
    expect(prisma.purchaseLine.deleteMany).toHaveBeenCalledWith({
      where: { organizationId: ORG, purchaseId: "pu1" },
    });
    expect(prisma.purchaseLine.createMany).toHaveBeenCalledWith({
      data: [
        {
          organizationId: ORG,
          purchaseId: "pu1",
          productId: "p2",
          quantity: 2,
          unitCost: new Prisma.Decimal(3),
        },
      ],
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "purchase.updated", organizationId: ORG }),
      expect.anything(),
    );
  });

  it("recibe la compra con una entrada de inventario por línea", async () => {
    const { service, prisma, inventory, audit } = build();
    prisma.purchase.findFirst.mockResolvedValue({ ...draft, status: "RECEIVED" });
    await service.receive(ORG, "pu1", "admin");
    expect(inventory.createMovementBatch).toHaveBeenCalledWith(
      ORG,
      [
        {
          productId: "p1",
          warehouseId: "w1",
          type: "IN",
          quantity: 10,
          reason: "Compra CMP-0001",
          idempotencyKey: "purchase:pu1:l1",
        },
      ],
      "admin",
      // El lote recibe el cliente de la transacción compartida con la compra.
      expect.objectContaining({ purchase: expect.any(Object) as unknown }),
    );
    expect(prisma.purchase.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "pu1", organizationId: ORG, status: "DRAFT" },
        data: expect.objectContaining({ status: "RECEIVED" }) as unknown,
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "purchase.received", organizationId: ORG }),
      expect.objectContaining({ purchase: expect.any(Object) as unknown }),
    );
  });

  it("no vuelve a generar inventario si la compra ya está recibida", async () => {
    const { service, prisma, inventory } = build();
    prisma.purchase.updateMany.mockResolvedValue({ count: 0 });
    prisma.purchase.findFirst.mockResolvedValue({ ...draft, status: "RECEIVED" });
    await service.receive(ORG, "pu1", "admin");
    expect(inventory.createMovementBatch).not.toHaveBeenCalled();
  });

  it("no recibe ni cancela compras en estados inválidos", async () => {
    const { service, prisma } = build();
    prisma.purchase.updateMany.mockResolvedValue({ count: 0 });
    prisma.purchase.findFirst.mockResolvedValue({ ...draft, status: "CANCELLED" });
    await expect(service.receive(ORG, "pu1", "admin")).rejects.toBeInstanceOf(ConflictException);
    prisma.purchase.findFirst.mockResolvedValue({ ...draft, status: "RECEIVED" });
    await expect(service.cancel(ORG, "pu1", "admin")).rejects.toBeInstanceOf(ConflictException);
  });

  it("responde 404 si la compra no existe en la organización", async () => {
    const { service, prisma } = build();
    prisma.purchase.findFirst.mockResolvedValue(null);
    await expect(service.getById(ORG, "nope")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("valida líneas, cantidades y productos repetidos", () => {
    const base = { number: "CMP-0002", supplierId: "s1", warehouseId: "w1" };
    expect(createPurchaseSchema.safeParse({ ...base, lines: [] }).success).toBe(false);
    expect(
      createPurchaseSchema.safeParse({
        ...base,
        lines: [{ productId: "00000000-0000-4000-8000-000000000001", quantity: 0, unitCost: 1 }],
      }).success,
    ).toBe(false);
    expect(
      createPurchaseSchema.safeParse({
        ...base,
        lines: [
          { productId: "00000000-0000-4000-8000-000000000001", quantity: 1, unitCost: 1 },
          { productId: "00000000-0000-4000-8000-000000000001", quantity: 2, unitCost: 1 },
        ],
      }).success,
    ).toBe(false);
    expect(updatePurchaseSchema.safeParse({}).success).toBe(false);
  });
});

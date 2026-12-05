import { ConflictException } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../../infrastructure/prisma/generated/client";
import type { PrismaService } from "../../infrastructure/prisma/prisma.module";
import type { AuditService } from "../audit/audit.service";
import type { CategoriesService } from "../categories";
import { CustomersService } from "../customers/customers.service";
import { InventoryService } from "../inventory/inventory.service";
import { ProductsService } from "../products/products.service";
import { WarehousesService } from "../warehouses/warehouses.service";
import { DEFAULT_ORGANIZATION_ID } from "../organizations/organization-context.service";
import { SalesService } from "./sales.service";

/**
 * Integración real contra PostgreSQL. Requiere TEST_DATABASE_URL apuntando a una base
 * de pruebas dedicada (nunca la de desarrollo). Sin esa variable, la suite se omite.
 */
const testUrl = process.env["TEST_DATABASE_URL"];
const describeIfDb = testUrl ? describe : describe.skip;

describeIfDb("SalesService (integración con PostgreSQL)", () => {
  let prisma: PrismaClient;
  let service: SalesService;
  let inventory: InventoryService;
  let customerId: string;
  let warehouseId: string;
  let productId: string;
  const actorId = "00000000-0000-4000-8000-00000000a006";
  const ORG = DEFAULT_ORGANIZATION_ID;
  const tag = `IV-${String(Date.now())}`;

  beforeAll(async () => {
    prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: testUrl ?? "" }) });
    const audit = { record: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const db = prisma as unknown as PrismaService;
    const products = new ProductsService(db, audit, {
      ensureExists: jest.fn().mockResolvedValue(undefined),
    } as unknown as CategoriesService);
    const warehouses = new WarehousesService(db, audit);
    const customers = new CustomersService(db, audit);
    inventory = new InventoryService(db, audit, products, warehouses);
    service = new SalesService(db, audit, customers, warehouses, products, inventory);

    const customer = await prisma.customer.create({
      data: { organizationId: ORG, code: `${tag}-CLI`, name: "Cliente de integración" },
    });
    customerId = customer.id;
    const warehouse = await prisma.warehouse.create({
      data: { organizationId: ORG, code: `${tag}-WH`, name: "Almacén de integración" },
    });
    warehouseId = warehouse.id;
    const product = await prisma.product.create({
      data: { organizationId: ORG, sku: `${tag}-SKU`, name: "Producto de integración", price: "20.00" },
    });
    productId = product.id;

    await inventory.createMovement(ORG, 
      {
        productId,
        warehouseId,
        type: "IN",
        quantity: 10,
        reason: "Stock inicial de integración",
        idempotencyKey: `${tag}-stock`,
      },
      actorId,
    );
  });

  afterAll(async () => {
    const ownSales = await prisma.sale.findMany({ where: { number: { startsWith: tag } }, select: { id: true } });
    if (ownSales.length > 0) {
      await prisma.inventoryMovement.deleteMany({
        where: { OR: ownSales.map((s) => ({ idempotencyKey: { startsWith: `sale:${s.id}:` } })) },
      });
    }
    await prisma.inventoryMovement.deleteMany({ where: { idempotencyKey: { startsWith: tag } } });
    await prisma.sale.deleteMany({ where: { number: { startsWith: tag } } });
    await prisma.customer.deleteMany({ where: { id: customerId } });
    await prisma.product.deleteMany({ where: { id: productId } });
    await prisma.warehouse.deleteMany({ where: { id: warehouseId } });
    await prisma.$disconnect();
  });

  it("confirma la venta descontando stock una sola vez", async () => {
    const sale = await service.create(ORG, 
      {
        number: `${tag}-1`,
        customerId,
        warehouseId,
        lines: [{ productId, quantity: 4, unitPrice: 19.9 }],
      },
      actorId,
    );

    const confirmed = await service.confirm(ORG, sale.id, actorId);
    expect(confirmed.status).toBe("CONFIRMED");
    expect(confirmed.confirmedAt).not.toBeNull();

    const stock = await inventory.getStock(ORG, { productId, warehouseId });
    expect(stock).toEqual([{ productId, warehouseId, quantity: 6 }]);

    await service.confirm(ORG, sale.id, actorId);
    const outMovements = await prisma.inventoryMovement.count({
      where: { idempotencyKey: { startsWith: `sale:${sale.id}:` } },
    });
    expect(outMovements).toBe(1);

    await expect(service.update(ORG, sale.id, { notes: "tarde" }, actorId)).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(service.cancel(ORG, sale.id, actorId)).rejects.toBeInstanceOf(ConflictException);
  });

  it("no confirma una venta sin saldo y la deja en borrador", async () => {
    const sale = await service.create(ORG, 
      {
        number: `${tag}-2`,
        warehouseId,
        lines: [{ productId, quantity: 100, unitPrice: 19.9 }],
      },
      actorId,
    );
    await expect(service.confirm(ORG, sale.id, actorId)).rejects.toBeInstanceOf(ConflictException);

    const current = await service.getById(ORG, sale.id);
    expect(current.status).toBe("DRAFT");
    const stock = await inventory.getStock(ORG, { productId, warehouseId });
    expect(stock).toEqual([{ productId, warehouseId, quantity: 6 }]);
  });

  it("dos confirmaciones simultáneas: una descuenta stock, la otra no duplica nada", async () => {
    const sale = await service.create(ORG, 
      { number: `${tag}-3`, warehouseId, lines: [{ productId, quantity: 1, unitPrice: 19.9 }] },
      actorId,
    );
    const before = await inventory.getStock(ORG, { productId, warehouseId });

    const results = await Promise.allSettled([service.confirm(ORG, sale.id, actorId), service.confirm(ORG, sale.id, actorId)]);
    expect(results.every((r) => r.status === "fulfilled")).toBe(true);

    const outMovements = await prisma.inventoryMovement.count({
      where: { idempotencyKey: { startsWith: `sale:${sale.id}:` } },
    });
    expect(outMovements).toBe(1);
    const after = await inventory.getStock(ORG, { productId, warehouseId });
    expect(after[0]?.quantity).toBe((before[0]?.quantity ?? 0) - 1);
    expect((await service.getById(ORG, sale.id)).status).toBe("CONFIRMED");
  });

  it("confirmación y cancelación simultáneas: el resultado final es coherente con el stock", async () => {
    const sale = await service.create(ORG, 
      { number: `${tag}-4`, warehouseId, lines: [{ productId, quantity: 1, unitPrice: 19.9 }] },
      actorId,
    );
    const before = await inventory.getStock(ORG, { productId, warehouseId });

    await Promise.allSettled([service.confirm(ORG, sale.id, actorId), service.cancel(ORG, sale.id, actorId)]);

    const current = await service.getById(ORG, sale.id);
    const outMovements = await prisma.inventoryMovement.count({
      where: { idempotencyKey: { startsWith: `sale:${sale.id}:` } },
    });
    const after = await inventory.getStock(ORG, { productId, warehouseId });
    if (current.status === "CONFIRMED") {
      expect(outMovements).toBe(1);
      expect(after[0]?.quantity).toBe((before[0]?.quantity ?? 0) - 1);
    } else {
      // Cancelada: ni movimiento ni descuento de stock.
      expect(current.status).toBe("CANCELLED");
      expect(outMovements).toBe(0);
      expect(after[0]?.quantity).toBe(before[0]?.quantity);
    }
  });

  it("fallo tras crear movimientos: la transacción revierte stock, estado y auditoría", async () => {
    const sale = await service.create(ORG, 
      { number: `${tag}-5`, warehouseId, lines: [{ productId, quantity: 2, unitPrice: 19.9 }] },
      actorId,
    );
    const before = await inventory.getStock(ORG, { productId, warehouseId });
    const failing = new SalesService(
      prisma as unknown as PrismaService,
      { record: jest.fn().mockRejectedValue(new Error("fallo inyectado")) } as unknown as AuditService,
      new CustomersService(prisma as unknown as PrismaService, { record: jest.fn() } as unknown as AuditService),
      new WarehousesService(prisma as unknown as PrismaService, { record: jest.fn() } as unknown as AuditService),
      new ProductsService(prisma as unknown as PrismaService, { record: jest.fn() } as unknown as AuditService, {
        ensureExists: jest.fn(),
      } as unknown as CategoriesService),
      inventory,
    );

    await expect(failing.confirm(ORG, sale.id, actorId)).rejects.toThrow("fallo inyectado");

    expect((await service.getById(ORG, sale.id)).status).toBe("DRAFT");
    const outMovements = await prisma.inventoryMovement.count({
      where: { idempotencyKey: { startsWith: `sale:${sale.id}:` } },
    });
    expect(outMovements).toBe(0);
    expect(await inventory.getStock(ORG, { productId, warehouseId })).toEqual(before);
  });
});

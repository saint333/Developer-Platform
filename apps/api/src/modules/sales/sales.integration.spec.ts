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
      data: { code: `${tag}-CLI`, name: "Cliente de integración" },
    });
    customerId = customer.id;
    const warehouse = await prisma.warehouse.create({
      data: { code: `${tag}-WH`, name: "Almacén de integración" },
    });
    warehouseId = warehouse.id;
    const product = await prisma.product.create({
      data: { sku: `${tag}-SKU`, name: "Producto de integración", price: "20.00" },
    });
    productId = product.id;

    await inventory.createMovement(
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
    const sale = await service.create(
      {
        number: `${tag}-1`,
        customerId,
        warehouseId,
        lines: [{ productId, quantity: 4, unitPrice: 19.9 }],
      },
      actorId,
    );

    const confirmed = await service.confirm(sale.id, actorId);
    expect(confirmed.status).toBe("CONFIRMED");
    expect(confirmed.confirmedAt).not.toBeNull();

    const stock = await inventory.getStock({ productId, warehouseId });
    expect(stock).toEqual([{ productId, warehouseId, quantity: 6 }]);

    await service.confirm(sale.id, actorId);
    const outMovements = await prisma.inventoryMovement.count({
      where: { idempotencyKey: { startsWith: `sale:${sale.id}:` } },
    });
    expect(outMovements).toBe(1);

    await expect(service.update(sale.id, { notes: "tarde" }, actorId)).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(service.cancel(sale.id, actorId)).rejects.toBeInstanceOf(ConflictException);
  });

  it("no confirma una venta sin saldo y la deja en borrador", async () => {
    const sale = await service.create(
      {
        number: `${tag}-2`,
        warehouseId,
        lines: [{ productId, quantity: 100, unitPrice: 19.9 }],
      },
      actorId,
    );
    await expect(service.confirm(sale.id, actorId)).rejects.toBeInstanceOf(ConflictException);

    const current = await service.getById(sale.id);
    expect(current.status).toBe("DRAFT");
    const stock = await inventory.getStock({ productId, warehouseId });
    expect(stock).toEqual([{ productId, warehouseId, quantity: 6 }]);
  });
});

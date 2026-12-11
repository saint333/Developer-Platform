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
  let secondProductId: string;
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
    const secondProduct = await prisma.product.create({
      data: { organizationId: ORG, sku: `${tag}-SKU2`, name: "Segundo producto", price: "5.00" },
    });
    secondProductId = secondProduct.id;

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
    await prisma.product.deleteMany({ where: { id: { in: [productId, secondProductId] } } });
    await prisma.warehouse.deleteMany({ where: { id: warehouseId } });
    await prisma.$disconnect();
  });

  it("summary cuenta cada línea una sola vez y coincide con la suma SQL", async () => {
    const from = new Date("2099-01-01T00:00:00Z");
    const to = new Date("2099-12-31T23:59:59Z");
    const confirmedAt = new Date("2099-06-15T12:00:00Z");
    // Varias ventas con varias líneas: con pocos datos el duplicado no siempre aparece.
    const SALES = 30;
    for (let i = 0; i < SALES; i++) {
      await prisma.sale.create({
        data: {
          organizationId: ORG,
          number: `${tag}-SUM-${String(i)}`,
          customerId,
          warehouseId,
          status: "CONFIRMED",
          confirmedAt,
          lines: {
            create: [
              { productId, quantity: 3, unitPrice: "20.00" },
              { productId: secondProductId, quantity: 1, unitPrice: "5.00" },
            ],
          },
        },
      });
    }

    const result = await service.summary(ORG, from, to);
    const sql = await prisma.$queryRaw<{ units: bigint; revenue: string }[]>`
      SELECT COALESCE(SUM(l.quantity), 0)::bigint AS units,
             COALESCE(SUM(l.quantity * l.unit_price), 0)::text AS revenue
      FROM sales s JOIN sale_lines l ON l.sale_id = s.id
      WHERE s.organization_id = ${ORG} AND s.status = 'CONFIRMED'
        AND s.confirmed_at >= ${from} AND s.confirmed_at <= ${to}`;

    expect(result.count).toBe(SALES);
    expect(result.units).toBe(Number(sql[0]?.units));
    expect(result.revenue.toFixed(2)).toBe(sql[0]?.revenue ? Number(sql[0].revenue).toFixed(2) : "0.00");
    expect(result.units).toBe(SALES * 4);
    expect(result.revenue.toFixed(2)).toBe(String(SALES * 65) + ".00");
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

  it("editar mientras se confirma: la edición pierde la carrera y no descuenta cantidades nuevas", async () => {
    const sale = await service.create(ORG,
      { number: `${tag}-EDIT`, warehouseId, lines: [{ productId, quantity: 1, unitPrice: 19.9 }] },
      actorId,
    );
    const before = await inventory.getStock(ORG, { productId, warehouseId });

    // Barrera real con PostgreSQL: la edición se pausa justo antes de reclamar la fila,
    // la confirmación completa su transacción y solo entonces la edición intenta escribir.
    let releaseEdit!: () => void;
    const editGate = new Promise<void>((resolve) => {
      releaseEdit = resolve;
    });
    let editPaused!: () => void;
    const paused = new Promise<void>((resolve) => {
      editPaused = resolve;
    });
    const extended = prisma.$extends({
      query: {
        sale: {
          async updateMany({ args, query }) {
            const where = args.where as { status?: string };
            const data = args.data as { updatedAt?: unknown };
            if (where.status === "DRAFT" && data.updatedAt) {
              editPaused();
              await editGate;
            }
            return query(args);
          },
        },
      },
    });
    const audit = { record: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const db = extended as unknown as PrismaService;
    const products = new ProductsService(db, audit, {
      ensureExists: jest.fn().mockResolvedValue(undefined),
    } as unknown as CategoriesService);
    const warehouses = new WarehousesService(db, audit);
    const editing = new SalesService(
      db,
      audit,
      new CustomersService(db, audit),
      warehouses,
      products,
      new InventoryService(db, audit, products, warehouses),
    );

    const edit = editing.update(
      ORG,
      sale.id,
      { lines: [{ productId, quantity: 5, unitPrice: 1 }] },
      actorId,
    );
    await paused;
    const confirmed = await service.confirm(ORG, sale.id, actorId);
    releaseEdit();
    await expect(edit).rejects.toBeInstanceOf(ConflictException);

    expect(confirmed.status).toBe("CONFIRMED");
    const stored = await prisma.sale.findFirstOrThrow({
      where: { id: sale.id, organizationId: ORG },
      include: { lines: true },
    });
    expect(stored.lines).toHaveLength(1);
    expect(stored.lines[0]?.quantity).toBe(1);
    const stock = await inventory.getStock(ORG, { productId, warehouseId });
    expect(stock[0]?.quantity).toBe((before[0]?.quantity ?? 0) - 1);
    expect(
      await prisma.inventoryMovement.count({
        where: { idempotencyKey: { startsWith: `sale:${sale.id}:` } },
      }),
    ).toBe(1);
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

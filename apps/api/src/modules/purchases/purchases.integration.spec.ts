import { ConflictException } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../../infrastructure/prisma/generated/client";
import type { AuditService } from "../audit/audit.service";
import type { CategoriesService } from "../categories";
import type { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { InventoryService } from "../inventory/inventory.service";
import { ProductsService } from "../products/products.service";
import { SuppliersService } from "../suppliers/suppliers.service";
import { WarehousesService } from "../warehouses/warehouses.service";
import { DEFAULT_ORGANIZATION_ID } from "../organizations/organization-context.service";
import { PurchasesService } from "./purchases.service";

/**
 * Integración real contra PostgreSQL. Requiere TEST_DATABASE_URL apuntando a una base
 * de pruebas dedicada (nunca la de desarrollo). Sin esa variable, la suite se omite.
 */
const testUrl = process.env["TEST_DATABASE_URL"];
const describeIfDb = testUrl ? describe : describe.skip;

describeIfDb("PurchasesService (integración con PostgreSQL)", () => {
  let prisma: PrismaClient;
  let service: PurchasesService;
  let inventory: InventoryService;
  let supplierId: string;
  let warehouseId: string;
  let productId: string;
  let secondProductId: string;
  let purchaseId: string;
  const actorId = "00000000-0000-4000-8000-00000000a005";
  const ORG = DEFAULT_ORGANIZATION_ID;
  const tag = `IP-${String(Date.now())}`;

  beforeAll(async () => {
    prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: testUrl ?? "" }) });
    const audit = { record: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const db = prisma as unknown as PrismaService;
    const products = new ProductsService(db, audit, {
      ensureExists: jest.fn().mockResolvedValue(undefined),
    } as unknown as CategoriesService);
    const warehouses = new WarehousesService(db, audit);
    const suppliers = new SuppliersService(db, audit);
    inventory = new InventoryService(db, audit, products, warehouses);
    service = new PurchasesService(db, audit, suppliers, warehouses, products, inventory);

    const supplier = await prisma.supplier.create({
      data: { organizationId: ORG, code: `${tag}-SUP`, name: "Proveedor de integración" },
    });
    supplierId = supplier.id;
    const warehouse = await prisma.warehouse.create({
      data: { organizationId: ORG, code: `${tag}-WH`, name: "Almacén de integración" },
    });
    warehouseId = warehouse.id;
    const product = await prisma.product.create({
      data: { organizationId: ORG, sku: `${tag}-SKU`, name: "Producto de integración", price: "12.50" },
    });
    productId = product.id;
    const secondProduct = await prisma.product.create({
      data: { organizationId: ORG, sku: `${tag}-SKU2`, name: "Segundo producto", price: "2.50" },
    });
    secondProductId = secondProduct.id;
  });

  afterAll(async () => {
    if (purchaseId) {
      await prisma.inventoryMovement.deleteMany({
        where: { idempotencyKey: { startsWith: `purchase:${purchaseId}:` } },
      });
      await prisma.purchase.deleteMany({ where: { id: purchaseId } });
    }
    await prisma.purchase.deleteMany({ where: { number: { startsWith: tag } } });
    await prisma.supplier.deleteMany({ where: { id: supplierId } });
    await prisma.product.deleteMany({ where: { id: { in: [productId, secondProductId] } } });
    await prisma.warehouse.deleteMany({ where: { id: warehouseId } });
    await prisma.$disconnect();
  });

  it("crea la compra y la recepción entra en inventario una sola vez", async () => {
    const created = await service.create(ORG, 
      {
        number: tag,
        supplierId,
        warehouseId,
        lines: [{ productId, quantity: 4, unitCost: 9.5 }],
      },
      actorId,
    );
    purchaseId = created.id;
    expect(created.status).toBe("DRAFT");

    const received = await service.receive(ORG, created.id, actorId);
    expect(received.status).toBe("RECEIVED");
    expect(received.receivedAt).not.toBeNull();

    const stock = await inventory.getStock(ORG, { productId, warehouseId });
    expect(stock).toEqual([{ productId, warehouseId, quantity: 4 }]);

    await service.receive(ORG, created.id, actorId);
    const movements = await prisma.inventoryMovement.count({
      where: { idempotencyKey: { startsWith: `purchase:${created.id}:` } },
    });
    expect(movements).toBe(1);
  });

  it("no permite editar ni cancelar una compra ya recibida", async () => {
    await expect(service.update(ORG, purchaseId, { notes: "tarde" }, actorId)).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(service.cancel(ORG, purchaseId, actorId)).rejects.toBeInstanceOf(ConflictException);
  });

  it("dos recepciones simultáneas: una entrada de stock y ninguna duplicada", async () => {
    const created = await service.create(ORG, 
      { number: `${tag}-2`, supplierId, warehouseId, lines: [{ productId, quantity: 3, unitCost: 9.5 }] },
      actorId,
    );
    const before = await inventory.getStock(ORG, { productId, warehouseId });

    const results = await Promise.allSettled([service.receive(ORG, created.id, actorId), service.receive(ORG, created.id, actorId)]);
    expect(results.every((r) => r.status === "fulfilled")).toBe(true);

    const movements = await prisma.inventoryMovement.count({
      where: { idempotencyKey: { startsWith: `purchase:${created.id}:` } },
    });
    expect(movements).toBe(1);
    const after = await inventory.getStock(ORG, { productId, warehouseId });
    expect(after[0]?.quantity).toBe((before[0]?.quantity ?? 0) + 3);
    await prisma.inventoryMovement.deleteMany({
      where: { idempotencyKey: { startsWith: `purchase:${created.id}:` } },
    });
    await prisma.purchase.deleteMany({ where: { id: created.id } });
  });

  it("editar mientras se recibe: la edición pierde la carrera y no reemplaza las líneas recibidas", async () => {
    const created = await service.create(ORG,
      { number: `${tag}-EDIT`, supplierId, warehouseId, lines: [{ productId, quantity: 2, unitCost: 9.5 }] },
      actorId,
    );
    const before = await inventory.getStock(ORG, { productId, warehouseId });

    // Barrera real con PostgreSQL: la edición se pausa justo antes de reclamar la fila,
    // la recepción completa su transacción y solo entonces la edición intenta escribir.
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
        purchase: {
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
    const editing = new PurchasesService(
      db,
      audit,
      new SuppliersService(db, audit),
      warehouses,
      products,
      new InventoryService(db, audit, products, warehouses),
    );

    const edit = editing.update(
      ORG,
      created.id,
      { lines: [{ productId: secondProductId, quantity: 99, unitCost: 1 }] },
      actorId,
    );
    await paused;
    const received = await service.receive(ORG, created.id, actorId);
    releaseEdit();
    await expect(edit).rejects.toBeInstanceOf(ConflictException);

    expect(received.status).toBe("RECEIVED");
    const stored = await prisma.purchase.findFirstOrThrow({
      where: { id: created.id, organizationId: ORG },
      include: { lines: true },
    });
    expect(stored.lines).toHaveLength(1);
    expect(stored.lines[0]?.productId).toBe(productId);
    expect(stored.lines[0]?.quantity).toBe(2);
    const stock = await inventory.getStock(ORG, { productId, warehouseId });
    expect(stock[0]?.quantity).toBe((before[0]?.quantity ?? 0) + 2);
    expect(
      await prisma.inventoryMovement.count({
        where: { idempotencyKey: { startsWith: `purchase:${created.id}:` } },
      }),
    ).toBe(1);

    await prisma.inventoryMovement.deleteMany({
      where: { idempotencyKey: { startsWith: `purchase:${created.id}:` } },
    });
    await prisma.purchase.deleteMany({ where: { id: created.id } });
  });

  it("recepción y cancelación simultáneas: el resultado final es coherente con el stock", async () => {
    const created = await service.create(ORG, 
      { number: `${tag}-3`, supplierId, warehouseId, lines: [{ productId, quantity: 2, unitCost: 9.5 }] },
      actorId,
    );
    const before = await inventory.getStock(ORG, { productId, warehouseId });

    await Promise.allSettled([service.receive(ORG, created.id, actorId), service.cancel(ORG, created.id, actorId)]);

    const current = await prisma.purchase.findFirstOrThrow({ where: { id: created.id, organizationId: ORG } });
    const movements = await prisma.inventoryMovement.count({
      where: { idempotencyKey: { startsWith: `purchase:${created.id}:` } },
    });
    const after = await inventory.getStock(ORG, { productId, warehouseId });
    if (current.status === "RECEIVED") {
      expect(movements).toBe(1);
      expect(after[0]?.quantity).toBe((before[0]?.quantity ?? 0) + 2);
    } else {
      expect(current.status).toBe("CANCELLED");
      expect(movements).toBe(0);
      expect(after[0]?.quantity).toBe(before[0]?.quantity);
    }
    await prisma.inventoryMovement.deleteMany({
      where: { idempotencyKey: { startsWith: `purchase:${created.id}:` } },
    });
    await prisma.purchase.deleteMany({ where: { id: created.id } });
  });

  it("fallo tras crear movimientos: la transacción revierte stock, estado y auditoría", async () => {
    const created = await service.create(ORG, 
      { number: `${tag}-4`, supplierId, warehouseId, lines: [{ productId, quantity: 5, unitCost: 9.5 }] },
      actorId,
    );
    const before = await inventory.getStock(ORG, { productId, warehouseId });
    const db = prisma as unknown as PrismaService;
    const products = new ProductsService(db, { record: jest.fn() } as unknown as AuditService, {
      ensureExists: jest.fn(),
    } as unknown as CategoriesService);
    const failing = new PurchasesService(
      db,
      { record: jest.fn().mockRejectedValue(new Error("fallo inyectado")) } as unknown as AuditService,
      new SuppliersService(db, { record: jest.fn() } as unknown as AuditService),
      new WarehousesService(db, { record: jest.fn() } as unknown as AuditService),
      products,
      inventory,
    );

    await expect(failing.receive(ORG, created.id, actorId)).rejects.toThrow("fallo inyectado");

    expect((await service.getById(ORG, created.id)).status).toBe("DRAFT");
    const movements = await prisma.inventoryMovement.count({
      where: { idempotencyKey: { startsWith: `purchase:${created.id}:` } },
    });
    expect(movements).toBe(0);
    expect(await inventory.getStock(ORG, { productId, warehouseId })).toEqual(before);
    await prisma.purchase.deleteMany({ where: { id: created.id } });
  });

  it("summary cuenta cada línea una sola vez y coincide con la suma SQL", async () => {
    const from = new Date("2098-01-01T00:00:00Z");
    const to = new Date("2098-12-31T23:59:59Z");
    const receivedAt = new Date("2098-06-15T12:00:00Z");
    // Varias compras con varias líneas: con pocos datos el duplicado no siempre aparece.
    const PURCHASES = 30;
    for (let i = 0; i < PURCHASES; i++) {
      await prisma.purchase.create({
        data: {
          organizationId: ORG,
          number: `${tag}-SUM-${String(i)}`,
          supplierId,
          warehouseId,
          status: "RECEIVED",
          receivedAt,
          lines: {
            create: [
              { productId, quantity: 3, unitCost: "4.00" },
              { productId: secondProductId, quantity: 1, unitCost: "2.50" },
            ],
          },
        },
      });
    }

    const result = await service.summary(ORG, from, to);
    const sql = await prisma.$queryRaw<{ units: bigint; cost: string }[]>`
      SELECT COALESCE(SUM(l.quantity), 0)::bigint AS units,
             COALESCE(SUM(l.quantity * l.unit_cost), 0)::text AS cost
      FROM purchases p JOIN purchase_lines l ON l.purchase_id = p.id
      WHERE p.organization_id = ${ORG} AND p.status = 'RECEIVED'
        AND p.received_at >= ${from} AND p.received_at <= ${to}`;

    expect(result.count).toBe(PURCHASES);
    expect(result.units).toBe(Number(sql[0]?.units));
    expect(result.units).toBe(PURCHASES * 4);
    expect(Number(result.cost).toFixed(2)).toBe(Number(sql[0]?.cost ?? 0).toFixed(2));
    expect(Number(result.cost).toFixed(2)).toBe((PURCHASES * 14.5).toFixed(2));
  });
});

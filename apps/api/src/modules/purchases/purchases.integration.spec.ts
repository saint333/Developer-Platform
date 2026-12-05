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
  });

  afterAll(async () => {
    if (purchaseId) {
      await prisma.inventoryMovement.deleteMany({
        where: { idempotencyKey: { startsWith: `purchase:${purchaseId}:` } },
      });
      await prisma.purchase.deleteMany({ where: { id: purchaseId } });
    }
    await prisma.supplier.deleteMany({ where: { id: supplierId } });
    await prisma.product.deleteMany({ where: { id: productId } });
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
});

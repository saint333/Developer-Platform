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
      data: { code: `${tag}-SUP`, name: "Proveedor de integración" },
    });
    supplierId = supplier.id;
    const warehouse = await prisma.warehouse.create({
      data: { code: `${tag}-WH`, name: "Almacén de integración" },
    });
    warehouseId = warehouse.id;
    const product = await prisma.product.create({
      data: { sku: `${tag}-SKU`, name: "Producto de integración", price: "12.50" },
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
    const created = await service.create(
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

    const received = await service.receive(created.id, actorId);
    expect(received.status).toBe("RECEIVED");
    expect(received.receivedAt).not.toBeNull();

    const stock = await inventory.getStock({ productId, warehouseId });
    expect(stock).toEqual([{ productId, warehouseId, quantity: 4 }]);

    await service.receive(created.id, actorId);
    const movements = await prisma.inventoryMovement.count({
      where: { idempotencyKey: { startsWith: `purchase:${created.id}:` } },
    });
    expect(movements).toBe(1);
  });

  it("no permite editar ni cancelar una compra ya recibida", async () => {
    await expect(service.update(purchaseId, { notes: "tarde" }, actorId)).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(service.cancel(purchaseId, actorId)).rejects.toBeInstanceOf(ConflictException);
  });
});

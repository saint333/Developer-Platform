import { ConflictException } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../../infrastructure/prisma/generated/client";
import type { AuditService } from "../audit/audit.service";
import type { PrismaService } from "../../infrastructure/prisma/prisma.module";
import type { CategoriesService } from "../categories/categories.service";
import { ProductsService } from "../products/products.service";
import { WarehousesService } from "../warehouses/warehouses.service";
import { InventoryService } from "./inventory.service";

/**
 * Integración real contra PostgreSQL. Requiere TEST_DATABASE_URL apuntando a una base
 * de pruebas dedicada (nunca la de desarrollo). Sin esa variable, la suite se omite.
 */
const testUrl = process.env["TEST_DATABASE_URL"];
const describeIfDb = testUrl ? describe : describe.skip;

describeIfDb("InventoryService (integración con PostgreSQL)", () => {
  let prisma: PrismaClient;
  let service: InventoryService;
  let productId: string;
  let warehouseId: string;
  const actorId = "00000000-0000-4000-8000-00000000a001";
  const tag = `it-${String(Date.now())}`;

  beforeAll(async () => {
    prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: testUrl ?? "" }) });
    const audit = { record: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const categories = {} as unknown as CategoriesService;
    const products = new ProductsService(prisma as unknown as PrismaService, audit, categories);
    const warehouses = new WarehousesService(prisma as unknown as PrismaService, audit);
    service = new InventoryService(
      prisma as unknown as PrismaService,
      audit,
      products,
      warehouses,
    );

    const product = await prisma.product.create({
      data: { sku: `SKU-${tag}`, name: "Producto de integración", price: 10 },
    });
    productId = product.id;
    const warehouse = await prisma.warehouse.create({
      data: { code: `WH-${tag}`.toUpperCase(), name: "Almacén de integración" },
    });
    warehouseId = warehouse.id;
  });

  afterAll(async () => {
    await prisma.inventoryMovement.deleteMany({ where: { warehouseId } });
    await prisma.warehouse.deleteMany({ where: { id: warehouseId } });
    await prisma.product.deleteMany({ where: { id: productId } });
    await prisma.$disconnect();
  });

  it("rechaza una salida que dejaría el saldo en negativo", async () => {
    await service.createMovement(
      { productId, warehouseId, type: "IN", quantity: 3, reason: null, idempotencyKey: `${tag}-in-1` },
      actorId,
    );

    await expect(
      service.createMovement(
        { productId, warehouseId, type: "OUT", quantity: 5, reason: null, idempotencyKey: `${tag}-out-1` },
        actorId,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("devuelve el mismo movimiento ante un reintento con la misma clave", async () => {
    const input = {
      productId,
      warehouseId,
      type: "IN" as const,
      quantity: 2,
      reason: null,
      idempotencyKey: `${tag}-retry`,
    };
    const first = await service.createMovement(input, actorId);
    const second = await service.createMovement(input, actorId);

    expect(second.id).toBe(first.id);
    const count = await prisma.inventoryMovement.count({
      where: { idempotencyKey: `${tag}-retry` },
    });
    expect(count).toBe(1);
  });
});

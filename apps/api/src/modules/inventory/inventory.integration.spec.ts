import { ConflictException } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../../infrastructure/prisma/generated/client";
import type { AuditService } from "../audit/audit.service";
import type { PrismaService } from "../../infrastructure/prisma/prisma.module";
import type { CategoriesService } from "../categories/categories.service";
import { ProductsService } from "../products/products.service";
import { WarehousesService } from "../warehouses/warehouses.service";
import { DEFAULT_ORGANIZATION_ID } from "../organizations/organization-context.service";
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
  const ORG = DEFAULT_ORGANIZATION_ID;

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
      data: { organizationId: ORG, sku: `SKU-${tag}`, name: "Producto de integración", price: 10 },
    });
    productId = product.id;
    const warehouse = await prisma.warehouse.create({
      data: { organizationId: ORG, code: `WH-${tag}`.toUpperCase(), name: "Almacén de integración" },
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
    await service.createMovement(ORG, 
      { productId, warehouseId, type: "IN", quantity: 3, reason: null, idempotencyKey: `${tag}-in-1` },
      actorId,
    );

    await expect(
      service.createMovement(ORG, 
        { productId, warehouseId, type: "OUT", quantity: 5, reason: null, idempotencyKey: `${tag}-out-1` },
        actorId,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("rechaza un ajuste negativo que dejaría el saldo en negativo", async () => {
    await service.createMovement(ORG, 
      { productId, warehouseId, type: "IN", quantity: 4, reason: null, idempotencyKey: `${tag}-adj-in` },
      actorId,
    );

    await expect(
      service.createMovement(ORG, 
        { productId, warehouseId, type: "ADJUSTMENT", quantity: -100, reason: "prueba", idempotencyKey: `${tag}-adj-neg` },
        actorId,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("dos salidas concurrentes que superan el saldo: solo una se acepta y el saldo nunca es negativo", async () => {
    const concurrentWarehouse = await prisma.warehouse.create({
      data: { organizationId: ORG, code: `WHC-${tag}`.toUpperCase(), name: "Almacén concurrencia" },
    });
    try {
      await service.createMovement(ORG, 
        { productId, warehouseId: concurrentWarehouse.id, type: "IN", quantity: 5, reason: null, idempotencyKey: `${tag}-conc-in` },
        actorId,
      );

      const outs = ["a", "b"].map((suffix) =>
        service.createMovement(ORG, 
          { productId, warehouseId: concurrentWarehouse.id, type: "OUT", quantity: 4, reason: null, idempotencyKey: `${tag}-conc-out-${suffix}` },
          actorId,
        ),
      );
      const results = await Promise.allSettled(outs);

      const fulfilled = results.filter((r) => r.status === "fulfilled");
      const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect(rejected[0]?.reason).toBeInstanceOf(ConflictException);

      // Las salidas se guardan con cantidad positiva y tipo OUT: el saldo resta por tipo.
      const groups = await prisma.inventoryMovement.groupBy({
        by: ["type"],
        where: { productId, warehouseId: concurrentWarehouse.id },
        _sum: { quantity: true },
      });
      const balance = groups.reduce((total, group) => {
        const qty = group._sum.quantity ?? 0;
        return total + (group.type === "OUT" ? -qty : qty);
      }, 0);
      expect(balance).toBe(1);
    } finally {
      await prisma.inventoryMovement.deleteMany({ where: { warehouseId: concurrentWarehouse.id } });
      await prisma.warehouse.deleteMany({ where: { id: concurrentWarehouse.id } });
    }
  });

  it("un ajuste positivo suma al saldo", async () => {
    const isolated = await prisma.warehouse.create({
      data: { organizationId: ORG, code: `WHA-${tag}`.toUpperCase(), name: "Almacén ajuste positivo" },
    });
    try {
      await service.createMovement(ORG, 
        { productId, warehouseId: isolated.id, type: "ADJUSTMENT", quantity: 7, reason: "alta", idempotencyKey: `${tag}-adj-pos` },
        actorId,
      );
      const stock = await service.getStock(ORG, { productId, warehouseId: isolated.id });
      expect(stock).toEqual([{ productId, warehouseId: isolated.id, quantity: 7 }]);
    } finally {
      await prisma.inventoryMovement.deleteMany({ where: { warehouseId: isolated.id } });
      await prisma.warehouse.deleteMany({ where: { id: isolated.id } });
    }
  });

  it("dos ajustes negativos concurrentes que juntos superan el saldo: uno se acepta, el saldo nunca es negativo", async () => {
    const isolated = await prisma.warehouse.create({
      data: { organizationId: ORG, code: `WHN-${tag}`.toUpperCase(), name: "Almacén ajuste negativo" },
    });
    try {
      await service.createMovement(ORG, 
        { productId, warehouseId: isolated.id, type: "IN", quantity: 5, reason: null, idempotencyKey: `${tag}-neg-in` },
        actorId,
      );
      const results = await Promise.allSettled(
        ["a", "b"].map((suffix) =>
          service.createMovement(ORG, 
            { productId, warehouseId: isolated.id, type: "ADJUSTMENT", quantity: -4, reason: "merma", idempotencyKey: `${tag}-neg-${suffix}` },
            actorId,
          ),
        ),
      );
      const fulfilled = results.filter((r) => r.status === "fulfilled");
      const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect(rejected[0]?.reason).toBeInstanceOf(ConflictException);

      const [stock] = await service.getStock(ORG, { productId, warehouseId: isolated.id });
      expect(stock?.quantity).toBe(1);
    } finally {
      await prisma.inventoryMovement.deleteMany({ where: { warehouseId: isolated.id } });
      await prisma.warehouse.deleteMany({ where: { id: isolated.id } });
    }
  });

  it("el saldo final coincide con la suma firmada de los movimientos", async () => {
    const isolated = await prisma.warehouse.create({
      data: { organizationId: ORG, code: `WHS-${tag}`.toUpperCase(), name: "Almacén suma" },
    });
    try {
      const steps = [
        { type: "IN" as const, quantity: 10 },
        { type: "OUT" as const, quantity: 3 },
        { type: "ADJUSTMENT" as const, quantity: -2 },
        { type: "ADJUSTMENT" as const, quantity: 5 },
      ];
      for (const [index, step] of steps.entries()) {
        await service.createMovement(ORG, 
          { productId, warehouseId: isolated.id, ...step, reason: null, idempotencyKey: `${tag}-sum-${String(index)}` },
          actorId,
        );
      }
      const rows = await prisma.inventoryMovement.findMany({ where: { warehouseId: isolated.id } });
      const expected = rows.reduce((total, row) => {
        if (row.type === "OUT") return total - row.quantity;
        return total + row.quantity;
      }, 0);
      const [stock] = await service.getStock(ORG, { productId, warehouseId: isolated.id });
      expect(expected).toBe(10);
      expect(stock?.quantity).toBe(expected);
    } finally {
      await prisma.inventoryMovement.deleteMany({ where: { warehouseId: isolated.id } });
      await prisma.warehouse.deleteMany({ where: { id: isolated.id } });
    }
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
    const first = await service.createMovement(ORG, input, actorId);
    const second = await service.createMovement(ORG, input, actorId);

    expect(second.id).toBe(first.id);
    const count = await prisma.inventoryMovement.count({
      where: { idempotencyKey: `${tag}-retry` },
    });
    expect(count).toBe(1);
  });
});

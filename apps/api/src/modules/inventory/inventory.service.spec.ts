import { ConflictException } from "@nestjs/common";
import type { PrismaService } from "../../infrastructure/prisma/prisma.module";
import type { AuditService } from "../audit";
import type { ProductsService } from "../products";
import type { WarehousesService } from "../warehouses";
import { InventoryService } from "./inventory.service";

const ORG = "org-1";

describe("InventoryService", () => {
  const productId = "11111111-1111-4111-8111-111111111111";
  const warehouseId = "22222222-2222-4222-8222-222222222222";
  const movement = {
    id: "m1",
    productId,
    warehouseId,
    type: "IN" as const,
    quantity: 10,
    reason: null,
    actorId: "admin",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
  };

  function build(options: { existing?: typeof movement | null; balanceGroups?: unknown[] } = {}) {
    const tx = {
      inventoryMovement: {
        groupBy: jest.fn().mockResolvedValue(options.balanceGroups ?? []),
        create: jest.fn().mockResolvedValue(movement),
      },
    };
    const prisma = {
      inventoryMovement: {
        findFirst: jest.fn().mockResolvedValue(options.existing ?? null),
        findMany: jest.fn().mockResolvedValue([movement]),
        count: jest.fn().mockResolvedValue(1),
        groupBy: jest.fn().mockResolvedValue([]),
      },
      $transaction: jest.fn((arg: unknown) =>
        typeof arg === "function"
          ? Promise.resolve((arg as (client: typeof tx) => Promise<unknown>)(tx))
          : Promise.resolve(arg),
      ),
    };
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    const products = { getById: jest.fn().mockResolvedValue({ id: productId }) };
    const warehouses = { ensureExists: jest.fn().mockResolvedValue(undefined) };
    const service = new InventoryService(
      prisma as unknown as PrismaService,
      audit as unknown as AuditService,
      products as unknown as ProductsService,
      warehouses as unknown as WarehousesService,
    );
    return { service, prisma, tx, audit };
  }

  const baseInput = {
    productId,
    warehouseId,
    type: "IN" as const,
    quantity: 10,
    reason: null,
    idempotencyKey: "mov-0000-0001",
  };

  it("registra una entrada en transacción Serializable y audita", async () => {
    const { service, prisma, tx, audit } = build();
    const result = await service.createMovement(ORG, baseInput, "admin");
    expect(result).toEqual(movement);
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: "Serializable",
    });
    const createMock = tx.inventoryMovement.create as jest.Mock<unknown, [{ data: Record<string, unknown> }]>;
    expect(createMock.mock.calls[0]?.[0].data).toEqual(
      expect.objectContaining({ type: "IN", quantity: 10, idempotencyKey: "mov-0000-0001" }),
    );
    // La auditoría se escribe dentro de la misma transacción que el movimiento.
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "inventory.movement_created" }),
      tx,
    );
  });

  it("devuelve el movimiento original ante un reintento con la misma clave", async () => {
    const { service, prisma } = build({ existing: movement });
    const result = await service.createMovement(ORG, baseInput, "admin");
    expect(result).toEqual(movement);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("rechaza reutilizar la clave de idempotencia con datos distintos", async () => {
    const { service } = build({ existing: movement });
    await expect(
      service.createMovement(ORG, { ...baseInput, quantity: 99 }, "admin"),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("rechaza una salida que dejaría el saldo negativo", async () => {
    const { service, tx } = build({
      balanceGroups: [{ type: "IN", _sum: { quantity: 4 } }],
    });
    await expect(
      service.createMovement(ORG, { ...baseInput, type: "OUT", quantity: 5 }, "admin"),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.inventoryMovement.create).not.toHaveBeenCalled();
  });

  it("permite una salida que deja el saldo exactamente en cero", async () => {
    const { service, tx } = build({
      balanceGroups: [{ type: "IN", _sum: { quantity: 5 } }],
    });
    await service.createMovement(ORG, { ...baseInput, type: "OUT", quantity: 5 }, "admin");
    expect(tx.inventoryMovement.create).toHaveBeenCalled();
  });

  it("calcula el saldo con ajustes negativos sin invertir el signo", async () => {
    const { service, tx } = build({
      balanceGroups: [
        { type: "IN", _sum: { quantity: 10 } },
        { type: "ADJUSTMENT", _sum: { quantity: -3 } },
      ],
    });
    await expect(
      service.createMovement(ORG, { ...baseInput, type: "OUT", quantity: 8 }, "admin"),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.inventoryMovement.create).not.toHaveBeenCalled();
  });
});

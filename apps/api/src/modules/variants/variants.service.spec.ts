import { ConflictException, NotFoundException } from "@nestjs/common";
import type { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { Prisma } from "../../infrastructure/prisma/generated/client";
import type { AuditService } from "../audit";
import type { ProductsService } from "../products";
import { createVariantSchema, updateVariantSchema } from "./dto/variant-input.dto";
import { VariantsService } from "./variants.service";

const ORG = "org-1";

describe("VariantsService", () => {
  const row = {
    id: "v1",
    productId: "p1",
    sku: "CAM-001-M-RJ",
    name: "Talla M, rojo",
    price: new Prisma.Decimal("21.50"),
    isActive: true,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  };

  function build() {
    const prisma = {
      productVariant: {
        findMany: jest.fn().mockResolvedValue([row]),
        count: jest.fn().mockResolvedValue(1),
        findFirst: jest.fn().mockResolvedValue(row),
        create: jest.fn().mockResolvedValue(row),
        update: jest.fn().mockResolvedValue(row),
      },
      // Cubre ambas formas de $transaction: callback transaccional y lote de lecturas.
      $transaction: jest.fn(),
    };
    prisma.$transaction.mockImplementation((operation: unknown) =>
      typeof operation === "function"
        ? (operation as (tx: unknown) => Promise<unknown>)(prisma)
        : Promise.all(operation as Promise<unknown>[]),
    );
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    const products = { getById: jest.fn().mockResolvedValue({ id: "p1" }) };
    const service = new VariantsService(
      prisma as unknown as PrismaService,
      audit as unknown as AuditService,
      products as unknown as ProductsService,
    );
    return { service, prisma, audit, products };
  }

  it("crea la variante con precio Decimal y audita", async () => {
    const { service, prisma, audit, products } = build();
    await service.create(
      ORG,
      { productId: "p1", sku: "CAM-001-M-RJ", name: "Talla M, rojo", price: 21.5 },
      "admin",
    );
    expect(products.getById).toHaveBeenCalledWith(ORG, "p1");
    expect(prisma.productVariant.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          organizationId: ORG,
          productId: "p1",
          sku: "CAM-001-M-RJ",
          name: "Talla M, rojo",
          price: new Prisma.Decimal("21.5"),
        },
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "variant.created", actorId: "admin", organizationId: ORG }),
      expect.anything(),
    );
  });

  it("hereda el precio del producto cuando la variante no define uno", async () => {
    const { service, prisma } = build();
    await service.create(ORG, { productId: "p1", sku: "CAM-001-L", name: "Talla L" }, "admin");
    expect(prisma.productVariant.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ price: null }) as unknown,
      }),
    );
  });

  it("rechaza un producto inexistente antes de crear", async () => {
    const { service, prisma, products } = build();
    products.getById.mockRejectedValue(new NotFoundException("Producto no encontrado"));
    await expect(
      service.create(ORG, { productId: "p404", sku: "CAM-001-X", name: "Inexistente" }, "admin"),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.productVariant.create).not.toHaveBeenCalled();
  });

  it("traduce el SKU duplicado a 409", async () => {
    const { service, prisma } = build();
    prisma.productVariant.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint", {
        code: "P2002",
        clientVersion: "test",
      }),
    );
    await expect(
      service.create(ORG, { productId: "p1", sku: "CAM-001-M-RJ", name: "Repetida" }, "admin"),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("filtra por organización, producto y estado al listar", async () => {
    const { service, prisma } = build();
    const result = await service.list(ORG, { page: 2, pageSize: 10, productId: "p1", isActive: true });
    expect(result.total).toBe(1);
    expect(prisma.productVariant.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 10,
        take: 10,
        where: { organizationId: ORG, productId: "p1", isActive: true },
      }),
    );
  });

  it("permite quitar el precio propio al actualizar", async () => {
    const { service, prisma, audit } = build();
    await service.update(ORG, "v1", { price: null }, "admin");
    expect(prisma.productVariant.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { sku: undefined, name: undefined, price: null },
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "variant.updated", entityId: "v1", organizationId: ORG }),
      expect.anything(),
    );
  });

  it("audita la desactivación", async () => {
    const { service, audit } = build();
    await service.updateStatus(ORG, "v1", { isActive: false }, "admin");
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "variant.deactivated", entityId: "v1" }),
      expect.anything(),
    );
  });

  it("valida el SKU y el producto de entrada", () => {
    expect(createVariantSchema.safeParse({ productId: "no-uuid", sku: "A", name: "" }).success).toBe(
      false,
    );
    expect(updateVariantSchema.safeParse({}).success).toBe(false);
    const normalized = createVariantSchema.parse({
      productId: "00000000-0000-4000-8000-000000000001",
      sku: "cam-001-m",
      name: "Talla M",
    });
    expect(normalized.sku).toBe("CAM-001-M");
    expect(
      createVariantSchema.safeParse({
        productId: "00000000-0000-4000-8000-000000000001",
        sku: "CAM 001",
        name: "Talla M",
      }).success,
    ).toBe(false);
  });
});

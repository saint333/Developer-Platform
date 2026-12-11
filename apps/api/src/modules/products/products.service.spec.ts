import { ConflictException, NotFoundException } from "@nestjs/common";
import type { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { Prisma } from "../../infrastructure/prisma/generated/client";
import type { AuditService } from "../audit";
import type { CategoriesService } from "../categories";
import { createProductSchema } from "./dto/product-input.dto";
import { ProductsService } from "./products.service";

const ORG = "org-1";

describe("ProductsService", () => {
  const category = { id: "c1", name: "Ropa", slug: "ropa" };
  const row = {
    id: "p1",
    sku: "CAM-001",
    name: "Camiseta",
    description: null,
    price: new Prisma.Decimal("19.99"),
    cost: new Prisma.Decimal("8.50"),
    isActive: true,
    category,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  };

  function build() {
    const prisma = {
      product: {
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
    const categories = { ensureExists: jest.fn().mockResolvedValue(undefined) };
    const service = new ProductsService(
      prisma as unknown as PrismaService,
      audit as unknown as AuditService,
      categories as unknown as CategoriesService,
    );
    return { service, prisma, audit, categories };
  }

  it("crea el producto con precio Decimal y audita", async () => {
    const { service, prisma, audit, categories } = build();
    await service.create(
      ORG,
      { sku: "CAM-001", name: "Camiseta", price: 19.99, categoryId: "c1" },
      "admin",
    );
    expect(categories.ensureExists).toHaveBeenCalledWith(ORG, "c1");
    expect(prisma.product.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          organizationId: ORG,
          sku: "CAM-001",
          name: "Camiseta",
          description: null,
          price: new Prisma.Decimal("19.99"),
          cost: null,
          categoryId: "c1",
        },
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "product.created", actorId: "admin", organizationId: ORG }),
      expect.anything(),
    );
  });

  it("rechaza una categoría inexistente antes de crear", async () => {
    const { service, prisma, categories } = build();
    categories.ensureExists.mockRejectedValue(new NotFoundException("Categoría no encontrada"));
    await expect(
      service.create(ORG, { sku: "CAM-001", name: "Camiseta", price: 19.99, categoryId: "c1" }, "admin"),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.product.create).not.toHaveBeenCalled();
  });

  it("traduce el SKU duplicado a 409", async () => {
    const { service, prisma } = build();
    prisma.product.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint", {
        code: "P2002",
        clientVersion: "test",
      }),
    );
    await expect(
      service.create(ORG, { sku: "CAM-001", name: "Camiseta", price: 19.99 }, "admin"),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("pagina y filtra por organización, texto, categoría y estado", async () => {
    const { service, prisma } = build();
    const result = await service.list(ORG, {
      page: 1,
      pageSize: 5,
      search: "cam",
      categoryId: "c1",
      isActive: true,
    });
    expect(result.total).toBe(1);
    expect(prisma.product.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        take: 5,
        where: {
          organizationId: ORG,
          OR: expect.any(Array) as unknown,
          categoryId: "c1",
          isActive: true,
        },
      }),
    );
  });

  it("permite quitar el coste y la categoría al actualizar", async () => {
    const { service, prisma, audit } = build();
    await service.update(ORG, "p1", { cost: null, categoryId: null }, "admin");
    expect(prisma.product.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          sku: undefined,
          name: undefined,
          description: undefined,
          price: undefined,
          cost: null,
          categoryId: null,
        },
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "product.updated", organizationId: ORG }),
      expect.anything(),
    );
  });

  it("registra la desactivación", async () => {
    const { service, audit } = build();
    await service.updateStatus(ORG, "p1", { isActive: false }, "admin");
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "product.deactivated", entityId: "p1" }),
      expect.anything(),
    );
  });
});

describe("createProductSchema", () => {
  it("normaliza el SKU y rechaza precios negativos", () => {
    const parsed = createProductSchema.safeParse({ sku: " cam-001 ", name: "Camiseta", price: 10 });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.sku).toBe("CAM-001");
    }
    expect(
      createProductSchema.safeParse({ sku: "CAM-001", name: "Camiseta", price: -1 }).success,
    ).toBe(false);
  });
});

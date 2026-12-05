import { ConflictException } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../../infrastructure/prisma/generated/client";
import type { AuditService } from "../audit/audit.service";
import type { PrismaService } from "../../infrastructure/prisma/prisma.module";
import type { CategoriesService } from "../categories/categories.service";
import { ProductsService } from "../products/products.service";
import { DEFAULT_ORGANIZATION_ID } from "../organizations/organization-context.service";
import { VariantsService } from "./variants.service";

/**
 * Integración real contra PostgreSQL. Requiere TEST_DATABASE_URL apuntando a una base
 * de pruebas dedicada (nunca la de desarrollo). Sin esa variable, la suite se omite.
 */
const testUrl = process.env["TEST_DATABASE_URL"];
const describeIfDb = testUrl ? describe : describe.skip;

describeIfDb("VariantsService (integración con PostgreSQL)", () => {
  let prisma: PrismaClient;
  let service: VariantsService;
  let productId: string;
  const actorId = "00000000-0000-4000-8000-00000000a002";
  const tag = `iv-${String(Date.now())}`;
  const ORG = DEFAULT_ORGANIZATION_ID;

  beforeAll(async () => {
    prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: testUrl ?? "" }) });
    const audit = { record: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const categories = {} as unknown as CategoriesService;
    const products = new ProductsService(prisma as unknown as PrismaService, audit, categories);
    service = new VariantsService(prisma as unknown as PrismaService, audit, products);

    const product = await prisma.product.create({
      data: {
        organizationId: ORG,
        sku: `SKU-${tag}`.toUpperCase(),
        name: "Producto de variantes",
        price: 10,
      },
    });
    productId = product.id;
  });

  afterAll(async () => {
    await prisma.productVariant.deleteMany({ where: { productId } });
    await prisma.product.deleteMany({ where: { id: productId } });
    await prisma.$disconnect();
  });

  it("crea la variante ligada al producto y detecta el SKU duplicado", async () => {
    const created = await service.create(
      ORG,
      { productId, sku: `${tag}-M`, name: "Talla M", price: 12.5 },
      actorId,
    );
    expect(created.productId).toBe(productId);
    expect(created.price?.toFixed(2)).toBe("12.50");

    await expect(
      service.create(ORG, { productId, sku: `${tag}-M`, name: "Talla M repetida" }, actorId),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("elimina las variantes en cascada con el producto", async () => {
    const extra = await prisma.product.create({
      data: {
        organizationId: ORG,
        sku: `SKU-${tag}-C`.toUpperCase(),
        name: "Producto cascada",
        price: 5,
      },
    });
    await service.create(
      ORG,
      { productId: extra.id, sku: `${tag}-C-1`, name: "Variante" },
      actorId,
    );

    await prisma.product.delete({ where: { id: extra.id } });

    const remaining = await prisma.productVariant.count({ where: { productId: extra.id } });
    expect(remaining).toBe(0);
  });
});

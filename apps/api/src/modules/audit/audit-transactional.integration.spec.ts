import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../../infrastructure/prisma/generated/client";
import type { PrismaService } from "../../infrastructure/prisma/prisma.module";
import type { CategoriesService } from "../categories/categories.service";
import { ProductsService } from "../products/products.service";
import type { AuditService } from "./audit.service";

/**
 * AUD-022: si la auditoría falla, la operación de negocio no debe quedar aplicada.
 * Se usa PostgreSQL real y un AuditService que falla de forma controlada.
 */
const testUrl = process.env["TEST_DATABASE_URL"];
const describeIfDb = testUrl ? describe : describe.skip;

const ORG = "00000000-0000-4000-8000-00000000e0a1";
const USER = "00000000-0000-4000-8000-00000000e1a1";

describeIfDb("Auditoría transaccional (integración con PostgreSQL)", () => {
  let prisma: PrismaClient;
  let products: ProductsService;
  const tag = `audit-tx-${String(Date.now())}`;

  beforeAll(async () => {
    prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: testUrl ?? "" }) });
    const db = prisma as unknown as PrismaService;
    await prisma.organization.upsert({
      where: { id: ORG },
      update: {},
      create: { id: ORG, name: "Org auditoría", slug: `audit-${tag}` },
    });
    await prisma.user.upsert({
      where: { id: USER },
      update: {},
      create: { id: USER, email: `audit-${tag}@test.local`, passwordHash: "x", name: "Auditoría" },
    });
    const failingAudit = {
      record: () => Promise.reject(new Error("auditoría no disponible")),
    } as unknown as AuditService;
    const categories = { ensureExists: () => Promise.resolve() } as unknown as CategoriesService;
    products = new ProductsService(db, failingAudit, categories);
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { organizationId: ORG } });
    await prisma.product.deleteMany({ where: { organizationId: ORG } });
    await prisma.user.deleteMany({ where: { id: USER } });
    await prisma.organization.deleteMany({ where: { id: ORG } });
    await prisma.$disconnect();
  });

  it("no persiste el alta si la auditoría falla", async () => {
    await expect(
      products.create(ORG, { sku: `${tag}-A`, name: "Producto A", price: 10 }, USER),
    ).rejects.toThrow(/auditoría no disponible/);
    expect(await prisma.product.count({ where: { organizationId: ORG, sku: `${tag}-A` } })).toBe(0);
  });

  it("no persiste la actualización si la auditoría falla", async () => {
    const product = await prisma.product.create({
      data: { organizationId: ORG, sku: `${tag}-B`, name: "Antes", price: 10 },
    });
    await expect(
      products.update(ORG, product.id, { name: "Después" }, USER),
    ).rejects.toThrow(/auditoría no disponible/);
    const after = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    expect(after.name).toBe("Antes");
  });
});

import { PrismaPg } from "@prisma/adapter-pg";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "./generated/client";
import { PrismaService } from "./prisma.service";
import { TenantUnitOfWork } from "./tenant-unit-of-work";
import { MissingTenantContextError } from "./tenant-context";
import { runSerializable } from "./serializable-transaction";

/**
 * Pruebas reales de aislamiento multiempresa con RLS (ADR 046).
 *
 * Se ejecutan con el rol de runtime (sin superusuario, sin BYPASSRLS), no con el propietario:
 * el propietario de las tablas vería todos los datos aunque las políticas existieran.
 * Requiere RLS_TEST_DATABASE_URL (rol de runtime) y TEST_DATABASE_URL (preparación).
 * Sin esas variables la suite se omite.
 */
const runtimeUrl = process.env["RLS_TEST_DATABASE_URL"];
const setupUrl = process.env["TEST_DATABASE_URL"];
const describeIfDb = runtimeUrl && setupUrl ? describe : describe.skip;

const ORG_A = "00000000-0000-4000-8000-00000000a001";
const ORG_B = "00000000-0000-4000-8000-00000000b001";
const USER_A = "00000000-0000-4000-8000-00000000a002";
const USER_B = "00000000-0000-4000-8000-00000000b002";

describeIfDb("RLS multiempresa (PostgreSQL real, rol de runtime)", () => {
  let prisma: PrismaService;
  let uow: TenantUnitOfWork;
  let setup: PrismaClient;
  let productA: string;
  let productB: string;
  let categoryA: string;
  let categoryB: string;
  let variantB: string;
  const tag = `RLS-${String(Date.now())}`;

  beforeAll(async () => {
    // La aplicación debe conectar con el rol de runtime: es el que está sujeto a RLS.
    process.env["DATABASE_URL"] = runtimeUrl ?? "";
    prisma = new PrismaService();
    await prisma.onModuleInit();
    uow = new TenantUnitOfWork(prisma);

    setup = new PrismaClient({ adapter: new PrismaPg({ connectionString: setupUrl ?? "" }) });
    await setup.$executeRawUnsafe(
      `INSERT INTO organizations (id, name, slug, is_active, created_at, updated_at)
       VALUES ($1, 'Org A RLS', $2, true, now(), now()), ($3, 'Org B RLS', $4, true, now(), now())
       ON CONFLICT (id) DO NOTHING`,
      ORG_A,
      `${tag}-a`,
      ORG_B,
      `${tag}-b`,
    );
    await setup.$executeRawUnsafe(
      `INSERT INTO users (id, name, email, password_hash, is_active, created_at, updated_at)
       VALUES ($1, 'Usuario A RLS', $2, 'x', true, now(), now()), ($3, 'Usuario B RLS', $4, 'x', true, now(), now())
       ON CONFLICT (id) DO NOTHING`,
      USER_A,
      `${tag}-a@example.com`,
      USER_B,
      `${tag}-b@example.com`,
    );
    for (const [org, user] of [
      [ORG_A, USER_A],
      [ORG_B, USER_B],
    ] as const) {
      await setup.$executeRawUnsafe(
        `INSERT INTO organization_members (id, organization_id, user_id, status, created_at, updated_at)
         VALUES ($1, $2, $3, 'ACTIVE', now(), now()) ON CONFLICT DO NOTHING`,
        randomUUID(),
        org,
        user,
      );
    }

    categoryA = randomUUID();
    categoryB = randomUUID();
    productA = randomUUID();
    productB = randomUUID();
    variantB = randomUUID();

    await uow.run({ userId: USER_A, organizationId: ORG_A }, async () => {
      await prisma.category.create({ data: { id: categoryA, organizationId: ORG_A, name: `${tag} cat A`, slug: `${tag}-cat-a` } });
      await prisma.product.create({
        data: { id: productA, organizationId: ORG_A, sku: `${tag}-A`, name: "Producto A", price: "10.00", categoryId: categoryA },
      });
    });
    await uow.run({ userId: USER_B, organizationId: ORG_B }, async () => {
      await prisma.category.create({ data: { id: categoryB, organizationId: ORG_B, name: `${tag} cat B`, slug: `${tag}-cat-b` } });
      await prisma.product.create({
        data: { id: productB, organizationId: ORG_B, sku: `${tag}-B`, name: "Producto B", price: "20.00", categoryId: categoryB },
      });
      await prisma.productVariant.create({
        data: { id: variantB, organizationId: ORG_B, productId: productB, sku: `${tag}-VB`, name: "Variante B" },
      });
    });
  });

  afterAll(async () => {
    await setup.$executeRawUnsafe(`DELETE FROM purchase_lines WHERE organization_id IN ($1, $2)`, ORG_A, ORG_B);
    await setup.$executeRawUnsafe(`DELETE FROM purchases WHERE organization_id IN ($1, $2)`, ORG_A, ORG_B);
    await setup.$executeRawUnsafe(`DELETE FROM inventory_movements WHERE organization_id IN ($1, $2)`, ORG_A, ORG_B);
    await setup.$executeRawUnsafe(`DELETE FROM products WHERE organization_id IN ($1, $2)`, ORG_A, ORG_B);
    await setup.$executeRawUnsafe(`DELETE FROM categories WHERE organization_id IN ($1, $2)`, ORG_A, ORG_B);
    await setup.$executeRawUnsafe(`DELETE FROM warehouses WHERE organization_id IN ($1, $2)`, ORG_A, ORG_B);
    await setup.$executeRawUnsafe(`DELETE FROM audit_logs WHERE action LIKE $1`, `${tag}%`);
    await setup.$executeRawUnsafe(`DELETE FROM organization_members WHERE organization_id IN ($1, $2)`, ORG_A, ORG_B);
    await setup.$executeRawUnsafe(`DELETE FROM users WHERE email LIKE $1`, `${tag}%`);
    await setup.$executeRawUnsafe(`DELETE FROM organizations WHERE id IN ($1, $2)`, ORG_A, ORG_B);
    await setup.$disconnect();
    await prisma.onModuleDestroy();
  });

  describe("lecturas", () => {
    it("una consulta SIN filtro de organización solo devuelve las filas del contexto", async () => {
      const products = await uow.run({ userId: USER_A, organizationId: ORG_A }, () =>
        prisma.product.findMany(),
      );
      expect(products.map((p) => p.id)).toContain(productA);
      expect(products.map((p) => p.id)).not.toContain(productB);
      expect(products.every((p) => p.organizationId === ORG_A)).toBe(true);
    });

    it("el contexto B solo ve datos de B y nunca los de A", async () => {
      const products = await uow.run({ userId: USER_B, organizationId: ORG_B }, () =>
        prisma.product.findMany(),
      );
      expect(products.map((p) => p.id)).toEqual([productB]);
    });

    it("buscar por id un registro de otra organización no devuelve nada", async () => {
      const found = await uow.run({ userId: USER_A, organizationId: ORG_A }, () =>
        prisma.product.findFirst({ where: { id: productB } }),
      );
      expect(found).toBeNull();
    });

    it("sin contexto no se ve ninguna fila tenant-scoped", async () => {
      const products = await uow.run({ userId: null, organizationId: null }, () =>
        prisma.product.findMany(),
      );
      expect(products).toHaveLength(0);
    });

    it("un contexto con organización inexistente no ve filas", async () => {
      const products = await uow.run(
        { userId: USER_A, organizationId: "00000000-0000-4000-8000-00000000ffff" },
        () => prisma.product.findMany(),
      );
      expect(products).toHaveLength(0);
    });

    it("las relaciones indirectas también quedan aisladas", async () => {
      const variantsA = await uow.run({ userId: USER_A, organizationId: ORG_A }, () =>
        prisma.productVariant.findMany(),
      );
      expect(variantsA).toHaveLength(0);
      const variantsB = await uow.run({ userId: USER_B, organizationId: ORG_B }, () =>
        prisma.productVariant.findMany(),
      );
      expect(variantsB.map((v) => v.id)).toEqual([variantB]);
    });

    it("consultar un modelo con RLS fuera de la unidad de trabajo falla de forma explícita", () => {
      expect(() => prisma.product.findMany()).toThrow(MissingTenantContextError);
    });
  });

  describe("escrituras", () => {
    it("permite crear en la organización del contexto", async () => {
      const created = await uow.run({ userId: USER_A, organizationId: ORG_A }, () =>
        prisma.product.create({
          data: { organizationId: ORG_A, sku: `${tag}-A2`, name: "Nuevo A", price: "5.00" },
        }),
      );
      expect(created.organizationId).toBe(ORG_A);
    });

    it("bloquea crear filas para otra organización", async () => {
      await expect(
        uow.run({ userId: USER_A, organizationId: ORG_A }, () =>
          prisma.product.create({
            data: { organizationId: ORG_B, sku: `${tag}-X`, name: "Intruso", price: "1.00" },
          }),
        ),
      ).rejects.toThrow();
    });

    it("bloquea actualizar y borrar registros de otra organización", async () => {
      const updated = await uow.run({ userId: USER_A, organizationId: ORG_A }, () =>
        prisma.product.updateMany({ where: { id: productB }, data: { name: "Modificado" } }),
      );
      expect(updated.count).toBe(0);
      const deleted = await uow.run({ userId: USER_A, organizationId: ORG_A }, () =>
        prisma.product.deleteMany({ where: { id: productB } }),
      );
      expect(deleted.count).toBe(0);
      const stillThere = await uow.run({ userId: USER_B, organizationId: ORG_B }, () =>
        prisma.product.findFirst({ where: { id: productB } }),
      );
      expect(stillThere?.name).toBe("Producto B");
    });

    it("bloquea insertar un hijo cuyo padre es de otra organización", async () => {
      await expect(
        uow.run({ userId: USER_A, organizationId: ORG_A }, () =>
          prisma.productVariant.create({
            data: {
              organizationId: ORG_A,
              productId: productB,
              sku: `${tag}-CROSS`,
              name: "Variante cruzada",
            },
          }),
        ),
      ).rejects.toThrow();
    });
  });

  describe("transacciones, pool y concurrencia", () => {
    it("una conexión reutilizada por el pool no conserva el contexto anterior", async () => {
      await uow.run({ userId: USER_A, organizationId: ORG_A }, () => prisma.product.findMany());
      const afterA = await uow.run({ userId: null, organizationId: null }, () =>
        prisma.product.findMany(),
      );
      expect(afterA).toHaveLength(0);
      const b = await uow.run({ userId: USER_B, organizationId: ORG_B }, () =>
        prisma.product.findMany(),
      );
      expect(b.map((p) => p.id)).toEqual([productB]);
    });

    it("transacciones concurrentes de A y B no mezclan resultados", async () => {
      const [a, b] = await Promise.all([
        uow.run({ userId: USER_A, organizationId: ORG_A }, async () => {
          await new Promise((resolve) => setTimeout(resolve, 40));
          return prisma.product.findMany();
        }),
        uow.run({ userId: USER_B, organizationId: ORG_B }, async () => {
          await new Promise((resolve) => setTimeout(resolve, 10));
          return prisma.product.findMany();
        }),
      ]);
      expect(a.every((p) => p.organizationId === ORG_A)).toBe(true);
      expect(b.every((p) => p.organizationId === ORG_B)).toBe(true);
    });

    it("un error revierte la operación y no deja contexto residual", async () => {
      await expect(
        uow.run({ userId: USER_A, organizationId: ORG_A }, async () => {
          await prisma.product.create({
            data: { organizationId: ORG_A, sku: `${tag}-ROLL`, name: "Rollback", price: "1.00" },
          });
          throw new Error("fallo simulado");
        }),
      ).rejects.toThrow("fallo simulado");
      const found = await uow.run({ userId: USER_A, organizationId: ORG_A }, () =>
        prisma.product.findMany({ where: { sku: `${tag}-ROLL` } }),
      );
      expect(found).toHaveLength(0);
      const noContext = await uow.run({ userId: null, organizationId: null }, () =>
        prisma.product.findMany({ where: { sku: `${tag}-A2` } }),
      );
      expect(noContext).toHaveLength(0);
    });

    it("las operaciones Serializable dentro de la unidad de trabajo conservan el contexto", async () => {
      const rows = await uow.run({ userId: USER_A, organizationId: ORG_A }, () =>
        runSerializable(prisma, async (tx) => tx.product.findMany()),
      );
      expect(rows.every((p) => p.organizationId === ORG_A)).toBe(true);
      expect(rows.map((p) => p.id)).not.toContain(productB);
    });
  });

  describe("privilegios y políticas", () => {
    it("el rol de runtime no es superusuario, no tiene BYPASSRLS ni es propietario", async () => {
      const [role] = await prisma.$queryRaw<
        { rolsuper: boolean; rolbypassrls: boolean; owner: boolean }[]
      >`
        SELECT r.rolsuper, r.rolbypassrls,
               EXISTS (
                 SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                 JOIN pg_roles o ON o.oid = c.relowner
                 WHERE n.nspname = 'public' AND c.relname = 'products' AND o.rolname = current_user
               ) AS "owner"
        FROM pg_roles r WHERE r.rolname = current_user
      `;
      expect(role?.rolsuper).toBe(false);
      expect(role?.rolbypassrls).toBe(false);
      expect(role?.owner).toBe(false);
    });

    it("las tablas protegidas tienen RLS y FORCE activos con políticas", async () => {
      const rows = await prisma.$queryRaw<
        { relname: string; rls: boolean; force: boolean; policies: number }[]
      >`
        SELECT c.relname, c.relrowsecurity AS rls, c.relforcerowsecurity AS force,
               (SELECT count(*)::int FROM pg_policy p WHERE p.polrelid = c.oid) AS policies
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'r'
          AND EXISTS (
            SELECT 1 FROM information_schema.columns col
            WHERE col.table_schema = 'public' AND col.table_name = c.relname
              AND col.column_name = 'organization_id'
          )
      `;
      expect(rows.length).toBeGreaterThan(10);
      for (const table of rows) {
        expect({ table: table.relname, rls: table.rls, force: table.force }).toEqual({
          table: table.relname,
          rls: true,
          force: true,
        });
        expect(table.policies).toBeGreaterThan(0);
      }
    });
  });
});

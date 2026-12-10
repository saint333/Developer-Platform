-- Multiempresa (ADR 026). Migración en fases:
--   1. Crear organizaciones y la organización predeterminada.
--   2. Añadir organization_id nullable y asignar TODOS los datos existentes a la predeterminada.
--   3. Verificar que no queda ninguna fila sin organización.
--   4. Aplicar NOT NULL, claves compuestas, unicidades por organización y retirar las globales.
-- No borra datos. Una base con datos previos conserva todo en la organización predeterminada.

-- ---------------------------------------------------------------------------
-- 1. Organizaciones
-- ---------------------------------------------------------------------------

-- CreateEnum
CREATE TYPE "organization_member_status" AS ENUM ('ACTIVE', 'SUSPENDED');

-- CreateTable
CREATE TABLE "organizations" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organization_members" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "status" "organization_member_status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organization_members_pkey" PRIMARY KEY ("id")
);

-- Organización predeterminada: id fijo para que la migración y el modo single la identifiquen.
INSERT INTO "organizations" ("id", "name", "slug", "is_active", "updated_at")
VALUES ('00000000-0000-4000-8000-000000000001', 'Organización predeterminada', 'default', true, CURRENT_TIMESTAMP);

-- Todos los usuarios existentes pasan a ser miembros activos de la predeterminada.
INSERT INTO "organization_members" ("id", "organization_id", "user_id", "status", "updated_at")
SELECT gen_random_uuid()::text, '00000000-0000-4000-8000-000000000001', "id", 'ACTIVE', CURRENT_TIMESTAMP
FROM "users";

-- ---------------------------------------------------------------------------
-- 2. organization_id nullable + backfill
-- ---------------------------------------------------------------------------

ALTER TABLE "audit_logs" ADD COLUMN "organization_id" TEXT;
ALTER TABLE "files" ADD COLUMN "organization_id" TEXT;
ALTER TABLE "user_roles" ADD COLUMN "organization_id" TEXT;
ALTER TABLE "categories" ADD COLUMN "organization_id" TEXT;
ALTER TABLE "products" ADD COLUMN "organization_id" TEXT;
ALTER TABLE "product_variants" ADD COLUMN "organization_id" TEXT;
ALTER TABLE "warehouses" ADD COLUMN "organization_id" TEXT;
ALTER TABLE "inventory_movements" ADD COLUMN "organization_id" TEXT;
ALTER TABLE "customers" ADD COLUMN "organization_id" TEXT;
ALTER TABLE "suppliers" ADD COLUMN "organization_id" TEXT;
ALTER TABLE "purchases" ADD COLUMN "organization_id" TEXT;
ALTER TABLE "purchase_lines" ADD COLUMN "organization_id" TEXT;
ALTER TABLE "sales" ADD COLUMN "organization_id" TEXT;
ALTER TABLE "sale_lines" ADD COLUMN "organization_id" TEXT;

-- Backfill: los datos existentes pertenecen a la única empresa de la instalación.
-- Las líneas toman la organización de su cabecera para mantener la coherencia.
UPDATE "audit_logs" SET "organization_id" = '00000000-0000-4000-8000-000000000001';
UPDATE "files" SET "organization_id" = '00000000-0000-4000-8000-000000000001';
UPDATE "user_roles" SET "organization_id" = '00000000-0000-4000-8000-000000000001';
UPDATE "categories" SET "organization_id" = '00000000-0000-4000-8000-000000000001';
UPDATE "products" SET "organization_id" = '00000000-0000-4000-8000-000000000001';
UPDATE "product_variants" AS v SET "organization_id" = p."organization_id"
FROM "products" AS p WHERE p."id" = v."product_id";
UPDATE "warehouses" SET "organization_id" = '00000000-0000-4000-8000-000000000001';
UPDATE "inventory_movements" SET "organization_id" = '00000000-0000-4000-8000-000000000001';
UPDATE "customers" SET "organization_id" = '00000000-0000-4000-8000-000000000001';
UPDATE "suppliers" SET "organization_id" = '00000000-0000-4000-8000-000000000001';
UPDATE "purchases" SET "organization_id" = '00000000-0000-4000-8000-000000000001';
UPDATE "purchase_lines" AS l SET "organization_id" = h."organization_id"
FROM "purchases" AS h WHERE h."id" = l."purchase_id";
UPDATE "sales" SET "organization_id" = '00000000-0000-4000-8000-000000000001';
UPDATE "sale_lines" AS l SET "organization_id" = h."organization_id"
FROM "sales" AS h WHERE h."id" = l."sale_id";

-- ---------------------------------------------------------------------------
-- 3. Verificación: ninguna fila de entidad empresarial puede quedar sin organización
-- ---------------------------------------------------------------------------

-- Una comprobación por tabla: el generador atribuye cada bloque a un único módulo (ADR 037).
DO $$
DECLARE
  missing BIGINT;
BEGIN
  SELECT COUNT(*) INTO missing FROM "user_roles" WHERE "organization_id" IS NULL;
  IF missing > 0 THEN
    RAISE EXCEPTION 'Migración multiempresa abortada: % filas de user_roles sin organization_id', missing;
  END IF;
END $$;

DO $$
DECLARE
  missing BIGINT;
BEGIN
  SELECT COUNT(*) INTO missing FROM "categories" WHERE "organization_id" IS NULL;
  IF missing > 0 THEN
    RAISE EXCEPTION 'Migración multiempresa abortada: % filas de categories sin organization_id', missing;
  END IF;
END $$;

DO $$
DECLARE
  missing BIGINT;
BEGIN
  SELECT COUNT(*) INTO missing FROM "products" WHERE "organization_id" IS NULL;
  IF missing > 0 THEN
    RAISE EXCEPTION 'Migración multiempresa abortada: % filas de products sin organization_id', missing;
  END IF;
END $$;

DO $$
DECLARE
  missing BIGINT;
BEGIN
  SELECT COUNT(*) INTO missing FROM "product_variants" WHERE "organization_id" IS NULL;
  IF missing > 0 THEN
    RAISE EXCEPTION 'Migración multiempresa abortada: % filas de product_variants sin organization_id', missing;
  END IF;
END $$;

DO $$
DECLARE
  missing BIGINT;
BEGIN
  SELECT COUNT(*) INTO missing FROM "warehouses" WHERE "organization_id" IS NULL;
  IF missing > 0 THEN
    RAISE EXCEPTION 'Migración multiempresa abortada: % filas de warehouses sin organization_id', missing;
  END IF;
END $$;

DO $$
DECLARE
  missing BIGINT;
BEGIN
  SELECT COUNT(*) INTO missing FROM "inventory_movements" WHERE "organization_id" IS NULL;
  IF missing > 0 THEN
    RAISE EXCEPTION 'Migración multiempresa abortada: % filas de inventory_movements sin organization_id', missing;
  END IF;
END $$;

DO $$
DECLARE
  missing BIGINT;
BEGIN
  SELECT COUNT(*) INTO missing FROM "customers" WHERE "organization_id" IS NULL;
  IF missing > 0 THEN
    RAISE EXCEPTION 'Migración multiempresa abortada: % filas de customers sin organization_id', missing;
  END IF;
END $$;

DO $$
DECLARE
  missing BIGINT;
BEGIN
  SELECT COUNT(*) INTO missing FROM "suppliers" WHERE "organization_id" IS NULL;
  IF missing > 0 THEN
    RAISE EXCEPTION 'Migración multiempresa abortada: % filas de suppliers sin organization_id', missing;
  END IF;
END $$;

DO $$
DECLARE
  missing BIGINT;
BEGIN
  SELECT COUNT(*) INTO missing FROM "purchases" WHERE "organization_id" IS NULL;
  IF missing > 0 THEN
    RAISE EXCEPTION 'Migración multiempresa abortada: % filas de purchases sin organization_id', missing;
  END IF;
END $$;

DO $$
DECLARE
  missing BIGINT;
BEGIN
  SELECT COUNT(*) INTO missing FROM "purchase_lines" WHERE "organization_id" IS NULL;
  IF missing > 0 THEN
    RAISE EXCEPTION 'Migración multiempresa abortada: % filas de purchase_lines sin organization_id', missing;
  END IF;
END $$;

DO $$
DECLARE
  missing BIGINT;
BEGIN
  SELECT COUNT(*) INTO missing FROM "sales" WHERE "organization_id" IS NULL;
  IF missing > 0 THEN
    RAISE EXCEPTION 'Migración multiempresa abortada: % filas de sales sin organization_id', missing;
  END IF;
END $$;

DO $$
DECLARE
  missing BIGINT;
BEGIN
  SELECT COUNT(*) INTO missing FROM "sale_lines" WHERE "organization_id" IS NULL;
  IF missing > 0 THEN
    RAISE EXCEPTION 'Migración multiempresa abortada: % filas de sale_lines sin organization_id', missing;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 4. NOT NULL, claves y unicidades por organización
-- ---------------------------------------------------------------------------

ALTER TABLE "user_roles" ALTER COLUMN "organization_id" SET NOT NULL;
ALTER TABLE "categories" ALTER COLUMN "organization_id" SET NOT NULL;
ALTER TABLE "products" ALTER COLUMN "organization_id" SET NOT NULL;
ALTER TABLE "product_variants" ALTER COLUMN "organization_id" SET NOT NULL;
ALTER TABLE "warehouses" ALTER COLUMN "organization_id" SET NOT NULL;
ALTER TABLE "inventory_movements" ALTER COLUMN "organization_id" SET NOT NULL;
ALTER TABLE "customers" ALTER COLUMN "organization_id" SET NOT NULL;
ALTER TABLE "suppliers" ALTER COLUMN "organization_id" SET NOT NULL;
ALTER TABLE "purchases" ALTER COLUMN "organization_id" SET NOT NULL;
ALTER TABLE "purchase_lines" ALTER COLUMN "organization_id" SET NOT NULL;
ALTER TABLE "sales" ALTER COLUMN "organization_id" SET NOT NULL;
ALTER TABLE "sale_lines" ALTER COLUMN "organization_id" SET NOT NULL;

-- Retirar unicidades globales y las claves de la tabla de roles de usuario.
DROP INDEX "categories_slug_key";
DROP INDEX "products_sku_key";
DROP INDEX "product_variants_sku_key";
DROP INDEX "warehouses_code_key";
DROP INDEX "customers_code_key";
DROP INDEX "suppliers_code_key";
DROP INDEX "purchases_number_key";
DROP INDEX "sales_number_key";
DROP INDEX "inventory_movements_idempotency_key_key";
DROP INDEX "inventory_movements_product_id_warehouse_id_idx";
DROP INDEX "products_category_id_idx";
DROP INDEX "purchase_lines_product_id_idx";
DROP INDEX "purchases_supplier_id_idx";
DROP INDEX "purchases_warehouse_id_idx";
DROP INDEX "sale_lines_product_id_idx";
DROP INDEX "sales_customer_id_idx";
DROP INDEX "sales_warehouse_id_idx";

-- Claves foráneas antiguas (se recrean compuestas más abajo).
ALTER TABLE "inventory_movements" DROP CONSTRAINT "inventory_movements_product_id_fkey";
ALTER TABLE "inventory_movements" DROP CONSTRAINT "inventory_movements_warehouse_id_fkey";
ALTER TABLE "product_variants" DROP CONSTRAINT "product_variants_product_id_fkey";
ALTER TABLE "products" DROP CONSTRAINT "products_category_id_fkey";
ALTER TABLE "purchase_lines" DROP CONSTRAINT "purchase_lines_product_id_fkey";
ALTER TABLE "purchase_lines" DROP CONSTRAINT "purchase_lines_purchase_id_fkey";
ALTER TABLE "purchases" DROP CONSTRAINT "purchases_supplier_id_fkey";
ALTER TABLE "purchases" DROP CONSTRAINT "purchases_warehouse_id_fkey";
ALTER TABLE "sale_lines" DROP CONSTRAINT "sale_lines_product_id_fkey";
ALTER TABLE "sale_lines" DROP CONSTRAINT "sale_lines_sale_id_fkey";
ALTER TABLE "sales" DROP CONSTRAINT "sales_customer_id_fkey";
ALTER TABLE "sales" DROP CONSTRAINT "sales_warehouse_id_fkey";

-- user_roles: la clave pasa a incluir la organización.
ALTER TABLE "user_roles" DROP CONSTRAINT "user_roles_pkey";
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_pkey" PRIMARY KEY ("user_id", "role_id", "organization_id");

-- Nuevas unicidades y índices por organización.
CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug");
CREATE INDEX "organization_members_user_id_idx" ON "organization_members"("user_id");
CREATE UNIQUE INDEX "organization_members_organization_id_user_id_key" ON "organization_members"("organization_id", "user_id");
CREATE INDEX "audit_logs_organization_id_idx" ON "audit_logs"("organization_id");
CREATE INDEX "files_organization_id_idx" ON "files"("organization_id");
CREATE INDEX "user_roles_organization_id_idx" ON "user_roles"("organization_id");
CREATE UNIQUE INDEX "categories_organization_id_slug_key" ON "categories"("organization_id", "slug");
CREATE UNIQUE INDEX "categories_organization_id_id_key" ON "categories"("organization_id", "id");
CREATE UNIQUE INDEX "products_organization_id_sku_key" ON "products"("organization_id", "sku");
CREATE UNIQUE INDEX "products_organization_id_id_key" ON "products"("organization_id", "id");
CREATE INDEX "products_organization_id_category_id_idx" ON "products"("organization_id", "category_id");
CREATE UNIQUE INDEX "product_variants_organization_id_sku_key" ON "product_variants"("organization_id", "sku");
CREATE UNIQUE INDEX "warehouses_organization_id_code_key" ON "warehouses"("organization_id", "code");
CREATE UNIQUE INDEX "warehouses_organization_id_id_key" ON "warehouses"("organization_id", "id");
CREATE UNIQUE INDEX "inventory_movements_organization_id_idempotency_key_key" ON "inventory_movements"("organization_id", "idempotency_key");
CREATE INDEX "inventory_movements_organization_id_product_id_warehouse_id_idx" ON "inventory_movements"("organization_id", "product_id", "warehouse_id");
CREATE UNIQUE INDEX "customers_organization_id_code_key" ON "customers"("organization_id", "code");
CREATE UNIQUE INDEX "customers_organization_id_id_key" ON "customers"("organization_id", "id");
CREATE UNIQUE INDEX "suppliers_organization_id_code_key" ON "suppliers"("organization_id", "code");
CREATE UNIQUE INDEX "suppliers_organization_id_id_key" ON "suppliers"("organization_id", "id");
CREATE UNIQUE INDEX "purchases_organization_id_number_key" ON "purchases"("organization_id", "number");
CREATE UNIQUE INDEX "purchases_organization_id_id_key" ON "purchases"("organization_id", "id");
CREATE INDEX "purchases_organization_id_supplier_id_idx" ON "purchases"("organization_id", "supplier_id");
CREATE INDEX "purchases_organization_id_warehouse_id_idx" ON "purchases"("organization_id", "warehouse_id");
CREATE INDEX "purchase_lines_organization_id_product_id_idx" ON "purchase_lines"("organization_id", "product_id");
CREATE UNIQUE INDEX "sales_organization_id_number_key" ON "sales"("organization_id", "number");
CREATE UNIQUE INDEX "sales_organization_id_id_key" ON "sales"("organization_id", "id");
CREATE INDEX "sales_organization_id_customer_id_idx" ON "sales"("organization_id", "customer_id");
CREATE INDEX "sales_organization_id_warehouse_id_idx" ON "sales"("organization_id", "warehouse_id");
CREATE INDEX "sale_lines_organization_id_product_id_idx" ON "sale_lines"("organization_id", "product_id");

-- Claves foráneas: a organización, y compuestas (organization_id, referencia) para impedir
-- relacionar entidades de organizaciones distintas.
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "files" ADD CONSTRAINT "files_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "categories" ADD CONSTRAINT "categories_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "products" ADD CONSTRAINT "products_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "products" ADD CONSTRAINT "products_organization_id_category_id_fkey" FOREIGN KEY ("organization_id", "category_id") REFERENCES "categories"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_organization_id_product_id_fkey" FOREIGN KEY ("organization_id", "product_id") REFERENCES "products"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "warehouses" ADD CONSTRAINT "warehouses_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_organization_id_product_id_fkey" FOREIGN KEY ("organization_id", "product_id") REFERENCES "products"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_organization_id_warehouse_id_fkey" FOREIGN KEY ("organization_id", "warehouse_id") REFERENCES "warehouses"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "customers" ADD CONSTRAINT "customers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_organization_id_supplier_id_fkey" FOREIGN KEY ("organization_id", "supplier_id") REFERENCES "suppliers"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_organization_id_warehouse_id_fkey" FOREIGN KEY ("organization_id", "warehouse_id") REFERENCES "warehouses"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase_lines" ADD CONSTRAINT "purchase_lines_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase_lines" ADD CONSTRAINT "purchase_lines_organization_id_purchase_id_fkey" FOREIGN KEY ("organization_id", "purchase_id") REFERENCES "purchases"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "purchase_lines" ADD CONSTRAINT "purchase_lines_organization_id_product_id_fkey" FOREIGN KEY ("organization_id", "product_id") REFERENCES "products"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sales" ADD CONSTRAINT "sales_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sales" ADD CONSTRAINT "sales_organization_id_customer_id_fkey" FOREIGN KEY ("organization_id", "customer_id") REFERENCES "customers"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sales" ADD CONSTRAINT "sales_organization_id_warehouse_id_fkey" FOREIGN KEY ("organization_id", "warehouse_id") REFERENCES "warehouses"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sale_lines" ADD CONSTRAINT "sale_lines_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sale_lines" ADD CONSTRAINT "sale_lines_organization_id_sale_id_fkey" FOREIGN KEY ("organization_id", "sale_id") REFERENCES "sales"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sale_lines" ADD CONSTRAINT "sale_lines_organization_id_product_id_fkey" FOREIGN KEY ("organization_id", "product_id") REFERENCES "products"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

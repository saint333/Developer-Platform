-- ADR 046: aislamiento multiempresa obligatorio con Row-Level Security.
--
-- El contexto llega de variables de sesión locales a la transacción:
--   app.organization_id  organización validada por el backend (text, nunca uuid)
--   app.user_id          usuario de la sesión
-- Si no hay contexto, las funciones devuelven NULL y las políticas deniegan por defecto.

CREATE SCHEMA IF NOT EXISTS app;

CREATE OR REPLACE FUNCTION app.current_org() RETURNS text
LANGUAGE sql STABLE PARALLEL SAFE AS $$
  SELECT NULLIF(current_setting('app.organization_id', true), '')
$$;

CREATE OR REPLACE FUNCTION app.current_user() RETURNS text
LANGUAGE sql STABLE PARALLEL SAFE AS $$
  SELECT NULLIF(current_setting('app.user_id', true), '')
$$;

COMMENT ON FUNCTION app.current_org() IS
  'Organización del contexto transaccional validado (NULL si no hay contexto).';
COMMENT ON FUNCTION app.current_user() IS
  'Usuario del contexto transaccional (NULL si no hay contexto).';

-- Marca de la semilla: es el único proceso que escribe filas globales (roles de sistema) con
-- `FORCE ROW LEVEL SECURITY`. La fija `prisma/seed.ts` en su propia transacción; el runtime nunca.
CREATE OR REPLACE FUNCTION app.seeding() RETURNS boolean
LANGUAGE sql STABLE PARALLEL SAFE AS $$
  SELECT coalesce(current_setting('app.seeding', true), '') = 'on'
$$;

COMMENT ON FUNCTION app.seeding() IS
  'True solo dentro de la transacción de la semilla (filas globales de plataforma).';

-- Índice de apoyo para las políticas que filtran por usuario.
CREATE INDEX IF NOT EXISTS organization_members_user_id_idx ON organization_members (user_id);

-- ---------------------------------------------------------------------------
-- Tablas tenant-scoped directas: la columna organization_id es obligatoria. Sin bloque `DO`:
-- una sentencia explícita por tabla deja el SQL filtrable por módulo en el generador (ADR 046).
-- ---------------------------------------------------------------------------
ALTER TABLE "organization_members" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "organization_members" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "organization_members_tenant_isolation" ON "organization_members";
CREATE POLICY "organization_members_tenant_isolation" ON "organization_members"
  USING (organization_id = app.current_org())
  WITH CHECK (organization_id = app.current_org());
ALTER TABLE "categories" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "categories" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "categories_tenant_isolation" ON "categories";
CREATE POLICY "categories_tenant_isolation" ON "categories"
  USING (organization_id = app.current_org())
  WITH CHECK (organization_id = app.current_org());
ALTER TABLE "products" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "products" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "products_tenant_isolation" ON "products";
CREATE POLICY "products_tenant_isolation" ON "products"
  USING (organization_id = app.current_org())
  WITH CHECK (organization_id = app.current_org());
ALTER TABLE "product_variants" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "product_variants" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "product_variants_tenant_isolation" ON "product_variants";
CREATE POLICY "product_variants_tenant_isolation" ON "product_variants"
  USING (organization_id = app.current_org())
  WITH CHECK (organization_id = app.current_org());
ALTER TABLE "warehouses" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "warehouses" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "warehouses_tenant_isolation" ON "warehouses";
CREATE POLICY "warehouses_tenant_isolation" ON "warehouses"
  USING (organization_id = app.current_org())
  WITH CHECK (organization_id = app.current_org());
ALTER TABLE "inventory_movements" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "inventory_movements" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "inventory_movements_tenant_isolation" ON "inventory_movements";
CREATE POLICY "inventory_movements_tenant_isolation" ON "inventory_movements"
  USING (organization_id = app.current_org())
  WITH CHECK (organization_id = app.current_org());
ALTER TABLE "files" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "files" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "files_tenant_isolation" ON "files";
CREATE POLICY "files_tenant_isolation" ON "files"
  USING (organization_id = app.current_org())
  WITH CHECK (organization_id = app.current_org());
ALTER TABLE "customers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "customers" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "customers_tenant_isolation" ON "customers";
CREATE POLICY "customers_tenant_isolation" ON "customers"
  USING (organization_id = app.current_org())
  WITH CHECK (organization_id = app.current_org());
ALTER TABLE "suppliers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "suppliers" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "suppliers_tenant_isolation" ON "suppliers";
CREATE POLICY "suppliers_tenant_isolation" ON "suppliers"
  USING (organization_id = app.current_org())
  WITH CHECK (organization_id = app.current_org());
ALTER TABLE "purchases" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "purchases" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "purchases_tenant_isolation" ON "purchases";
CREATE POLICY "purchases_tenant_isolation" ON "purchases"
  USING (organization_id = app.current_org())
  WITH CHECK (organization_id = app.current_org());
ALTER TABLE "purchase_lines" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "purchase_lines" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "purchase_lines_tenant_isolation" ON "purchase_lines";
CREATE POLICY "purchase_lines_tenant_isolation" ON "purchase_lines"
  USING (organization_id = app.current_org())
  WITH CHECK (organization_id = app.current_org());
ALTER TABLE "sales" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sales" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "sales_tenant_isolation" ON "sales";
CREATE POLICY "sales_tenant_isolation" ON "sales"
  USING (organization_id = app.current_org())
  WITH CHECK (organization_id = app.current_org());
ALTER TABLE "sale_lines" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sale_lines" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "sale_lines_tenant_isolation" ON "sale_lines";
CREATE POLICY "sale_lines_tenant_isolation" ON "sale_lines"
  USING (organization_id = app.current_org())
  WITH CHECK (organization_id = app.current_org());;

-- Membresías y roles del usuario: la identidad necesita leer las propias antes de que exista
-- organización en el contexto (validación de `X-Organization-Id` y carga de permisos).
DROP POLICY IF EXISTS organization_members_self_read ON organization_members;
CREATE POLICY organization_members_self_read ON organization_members
  FOR SELECT USING (user_id = app.current_user());

DROP POLICY IF EXISTS user_roles_self_read ON user_roles;
CREATE POLICY user_roles_self_read ON user_roles
  FOR SELECT USING (user_id = app.current_user());

ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_roles FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS user_roles_tenant_isolation ON user_roles;
CREATE POLICY user_roles_tenant_isolation ON user_roles
  USING (organization_id = app.current_org())
  WITH CHECK (organization_id = app.current_org());

-- ---------------------------------------------------------------------------
-- Roles: los de sistema (organization_id NULL) son catálogo global de lectura.
-- Un usuario ve además los roles que tiene asignados, para poder resolver sus permisos.
-- ---------------------------------------------------------------------------
ALTER TABLE roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE roles FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS roles_read ON roles;
CREATE POLICY roles_read ON roles
  FOR SELECT USING (
    organization_id IS NULL
    OR organization_id = app.current_org()
    OR EXISTS (
      SELECT 1 FROM user_roles ur
      WHERE ur.role_id = roles.id AND ur.user_id = app.current_user()
    )
  );

DROP POLICY IF EXISTS roles_write ON roles;
CREATE POLICY roles_write ON roles
  USING (
    organization_id = app.current_org()
    OR (organization_id IS NULL AND app.seeding())
  )
  WITH CHECK (
    organization_id = app.current_org()
    -- La semilla crea el rol de sistema (organization_id NULL); es el único caso global.
    OR (organization_id IS NULL AND app.seeding())
  );

-- ---------------------------------------------------------------------------
-- Relación rol-permiso (tenant-scoped indirecto: no tiene organization_id).
-- ---------------------------------------------------------------------------
ALTER TABLE role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE role_permissions FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS role_permissions_read ON role_permissions;
CREATE POLICY role_permissions_read ON role_permissions
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM roles r WHERE r.id = role_permissions.role_id)
  );

DROP POLICY IF EXISTS role_permissions_write ON role_permissions;
CREATE POLICY role_permissions_write ON role_permissions
  USING (
    EXISTS (
      SELECT 1 FROM roles r
      WHERE r.id = role_permissions.role_id AND r.organization_id = app.current_org()
    )
    -- Segunda ejecución de la semilla: el `upsert` choca con la fila global existente.
    OR (
      app.seeding()
      AND EXISTS (
        SELECT 1 FROM roles r
        WHERE r.id = role_permissions.role_id AND r.organization_id IS NULL
      )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM roles r
      WHERE r.id = role_permissions.role_id AND r.organization_id = app.current_org()
    )
    -- La semilla asocia permisos al rol de sistema, que no pertenece a ninguna organización.
    OR (
      app.seeding()
      AND EXISTS (
        SELECT 1 FROM roles r
        WHERE r.id = role_permissions.role_id AND r.organization_id IS NULL
      )
    )
  );

-- ---------------------------------------------------------------------------
-- Auditoría: lectura solo de la organización activa. Los eventos de plataforma
-- (organization_id NULL) solo existen sin contexto de organización: es el caso de login y
-- refresh, que no tienen organización. PostgreSQL exige esta visibilidad también para
-- `INSERT ... RETURNING`, que es como Prisma inserta.
-- No hay políticas de UPDATE ni DELETE: la auditoría es inmutable para el runtime.
-- ---------------------------------------------------------------------------
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS audit_logs_read ON audit_logs;
CREATE POLICY audit_logs_read ON audit_logs
  FOR SELECT USING (
    organization_id = app.current_org()
    OR (organization_id IS NULL AND app.current_org() IS NULL)
  );

DROP POLICY IF EXISTS audit_logs_insert ON audit_logs;
CREATE POLICY audit_logs_insert ON audit_logs
  FOR INSERT WITH CHECK (
    organization_id = app.current_org()
    OR (organization_id IS NULL AND app.current_org() IS NULL)
  );

-- ---------------------------------------------------------------------------
-- Notificaciones: por usuario, no por organización.
-- ---------------------------------------------------------------------------
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS notifications_read ON notifications;
CREATE POLICY notifications_read ON notifications
  FOR SELECT USING (user_id = app.current_user());

DROP POLICY IF EXISTS notifications_update ON notifications;
CREATE POLICY notifications_update ON notifications
  FOR UPDATE USING (user_id = app.current_user())
  WITH CHECK (user_id = app.current_user());

DROP POLICY IF EXISTS notifications_insert ON notifications;
CREATE POLICY notifications_insert ON notifications
  FOR INSERT WITH CHECK (app.current_user() IS NOT NULL);

-- AUD-006: los roles dejan de ser globales y mutables.
--
-- - Los roles históricos se conservan como roles de SISTEMA (organization_id NULL): mantienen sus
--   asignaciones y permisos, pero dejan de ser editables o asignables desde la API de tenant.
-- - Los roles personalizados que se creen a partir de ahora pertenecen obligatoriamente a una
--   organización y no son visibles fuera de ella.
-- - El nombre es único dentro de la organización. Dos organizaciones pueden usar el mismo nombre.
ALTER TABLE "roles" ADD COLUMN "organization_id" TEXT;
ALTER TABLE "roles" ADD COLUMN "is_system" BOOLEAN NOT NULL DEFAULT false;

UPDATE "roles" SET "is_system" = true;

DROP INDEX "roles_name_key";
CREATE UNIQUE INDEX "roles_organization_id_name_key" ON "roles"("organization_id", "name");
CREATE INDEX "roles_organization_id_idx" ON "roles"("organization_id");

ALTER TABLE "roles" ADD CONSTRAINT "roles_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- Un rol es de sistema (sin organización) o personalizado (con organización), nunca ambos ni ninguno.
ALTER TABLE "roles" ADD CONSTRAINT "roles_scope_check"
  CHECK (("is_system" AND "organization_id" IS NULL) OR (NOT "is_system" AND "organization_id" IS NOT NULL));

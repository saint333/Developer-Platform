import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/infrastructure/prisma/generated/client";
import { loadEnv } from "../src/config/env";

/**
 * Provisión idempotente de los roles PostgreSQL de la plataforma (ADR 046).
 *
 * - `app_runtime`: única conexión de la aplicación. Sin superusuario, sin BYPASSRLS y sin ser
 *   propietario de las tablas, de modo que las políticas RLS se le aplican siempre.
 * - El rol de `MIGRATE_DATABASE_URL` (propietario del esquema) solo se usa para migraciones,
 *   seeds y esta provisión.
 *
 * Uso: MIGRATE_DATABASE_URL=... DB_RUNTIME_USER=app_runtime DB_RUNTIME_PASSWORD=... pnpm run db:roles
 */

const ROLE_PATTERN = /^[a-z_][a-z0-9_]{0,62}$/;

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === "") {
    throw new Error(`${name} es obligatoria para provisionar los roles (ADR 046)`);
  }
  return value.trim();
}

async function main(): Promise<void> {
  const env = loadEnv();
  const ownerUrl = env.MIGRATE_DATABASE_URL ?? env.DATABASE_URL;
  const role = process.env["DB_RUNTIME_USER"]?.trim() || "app_runtime";
  if (!ROLE_PATTERN.test(role)) {
    throw new Error("DB_RUNTIME_USER solo admite minúsculas, dígitos y guion bajo");
  }
  const password = requireEnv("DB_RUNTIME_PASSWORD");
  if (password.length < 16) {
    throw new Error("DB_RUNTIME_PASSWORD debe tener al menos 16 caracteres");
  }

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: ownerUrl }) });
  const quotedRole = `"${role}"`;
  const quotedPassword = `'${password.replace(/'/g, "''")}'`;
  try {
    const existing = await prisma.$queryRaw<{ exists: boolean }[]>`
      SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = ${role}) AS "exists"
    `;
    if (existing[0]?.exists) {
      // Revoca cualquier privilegio elevado que hubiera quedado de una provisión anterior.
      await prisma.$executeRawUnsafe(
        `ALTER ROLE ${quotedRole} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD ${quotedPassword}`,
      );
    } else {
      await prisma.$executeRawUnsafe(
        `CREATE ROLE ${quotedRole} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD ${quotedPassword}`,
      );
    }

    await prisma.$executeRawUnsafe(`GRANT USAGE ON SCHEMA public, app TO ${quotedRole}`);
    await prisma.$executeRawUnsafe(
      `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${quotedRole}`,
    );
    await prisma.$executeRawUnsafe(
      `GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${quotedRole}`,
    );
    await prisma.$executeRawUnsafe(
      `GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA app TO ${quotedRole}`,
    );

    // Objetos que creen las migraciones futuras heredan los mismos privilegios mínimos.
    await prisma.$executeRawUnsafe(
      `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${quotedRole}`,
    );
    await prisma.$executeRawUnsafe(
      `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO ${quotedRole}`,
    );
    await prisma.$executeRawUnsafe(
      `ALTER DEFAULT PRIVILEGES IN SCHEMA app GRANT EXECUTE ON FUNCTIONS TO ${quotedRole}`,
    );

    const [check] = await prisma.$queryRaw<{ rolsuper: boolean; rolbypassrls: boolean }[]>`
      SELECT r.rolsuper, r.rolbypassrls FROM pg_roles r WHERE r.rolname = ${role}
    `;
    if (!check || check.rolsuper || check.rolbypassrls) {
      throw new Error(`El rol ${role} quedó con privilegios elevados: revisa la provisión`);
    }
    const [rls] = await prisma.$queryRaw<{ tables: number; conRls: number }[]>`
      SELECT count(*)::int AS "tables", count(*) FILTER (WHERE c.relrowsecurity AND c.relforcerowsecurity)::int AS "conRls"
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r'
        AND EXISTS (
          SELECT 1 FROM information_schema.columns col
          WHERE col.table_schema = 'public' AND col.table_name = c.relname
            AND col.column_name = 'organization_id'
        )
    `;
    console.log(
      `Rol ${role} provisionado: sin superusuario, sin BYPASSRLS. ` +
        `Tablas con organization_id protegidas: ${rls?.conRls ?? 0}/${rls?.tables ?? 0}.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

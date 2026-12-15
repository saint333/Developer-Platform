import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/infrastructure/prisma/generated/client";
import { loadEnv } from "../src/config/env";

/**
 * Auditoría automatizada de la cobertura RLS (ADR 046). Falla si una tabla tenant-scoped no está
 * clasificada, si le falta RLS, FORCE o política, o si el rol de runtime puede saltarse las
 * políticas. Pensada para CI: detecta regresiones futuras, no solo el estado actual.
 *
 * Uso: DATABASE_URL=... [RLS_RUNTIME_ROLE=app_runtime] pnpm run db:check-rls
 */

/** Tablas sin RLS por diseño, con el motivo. Cualquier otra tabla debe estar protegida. */
const GLOBAL_TABLES: Record<string, string> = {
  users: "identidad global: el login busca por email antes de tener organización",
  sessions: "identidad global: el refresh busca por hash antes de tener organización",
  organizations: "catálogo de organizaciones; la pertenencia se comprueba en organization_members",
  permissions: "catálogo global de permisos",
  password_reset_tokens: "token de un solo uso por usuario; se busca por hash antes de tener organización",
};

const IGNORED_TABLES = new Set(["_prisma_migrations", "spatial_ref_sys"]);

interface PrismaModel {
  model: string;
  table: string;
  organizationColumn: boolean;
}

interface TableState {
  table: string;
  rls: boolean;
  force: boolean;
  policies: { name: string; qual: string; withCheck: string }[];
}

function readModels(schemaPath: string): PrismaModel[] {
  const schema = readFileSync(schemaPath, "utf8");
  const models: PrismaModel[] = [];
  for (const match of schema.matchAll(/^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm)) {
    const body = match[2] ?? "";
    const mapped = /@@map\("([^"]+)"\)/.exec(body);
    models.push({
      model: match[1] ?? "",
      table: mapped?.[1] ?? match[1] ?? "",
      organizationColumn: /\borganizationId\b/.test(body),
    });
  }
  return models;
}

function readTenantModels(sourcePath: string): Set<string> {
  const source = readFileSync(sourcePath, "utf8");
  const start = source.indexOf("new Set([");
  const end = source.indexOf("])", start);
  const block = source.slice(start, end);
  return new Set([...block.matchAll(/"([A-Za-z]+)"/g)].map((m) => m[1] ?? ""));
}

async function main(): Promise<void> {
  const root = join(__dirname, "..");
  const models = readModels(join(root, "prisma/schema.prisma"));
  const tenantModels = readTenantModels(
    join(root, "src/infrastructure/prisma/tenant-context.ts"),
  );

  const env = loadEnv();
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: env.MIGRATE_DATABASE_URL ?? env.DATABASE_URL }),
  });
  const problems: string[] = [];
  try {
    const tables = await prisma.$queryRaw<
      { relname: string; relrowsecurity: boolean; relforcerowsecurity: boolean }[]
    >`
      SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r'
      ORDER BY c.relname
    `;
    const policies = await prisma.$queryRaw<
      { tablename: string; policyname: string; qual: string | null; withCheck: string | null }[]
    >`
      SELECT tablename, policyname, qual, with_check AS "withCheck" FROM pg_policies
      WHERE schemaname = 'public'
    `;
    const state = new Map<string, TableState>();
    for (const table of tables) {
      state.set(table.relname, {
        table: table.relname,
        rls: table.relrowsecurity,
        force: table.relforcerowsecurity,
        policies: policies
          .filter((p) => p.tablename === table.relname)
          .map((p) => ({ name: p.policyname, qual: p.qual ?? "", withCheck: p.withCheck ?? "" })),
      });
    }

    const rows: string[] = ["| Tabla | Modelo | Clasificación | RLS | FORCE | Políticas |", "|---|---|---|---|---|---|"];
    for (const model of models) {
      const table = state.get(model.table);
      if (!table) {
        problems.push(`La tabla "${model.table}" del modelo ${model.model} no existe en la base`);
        continue;
      }
      // El conjunto de la aplicación usa el nombre del delegado Prisma (camelCase).
      const delegate = `${model.model.charAt(0).toLowerCase()}${model.model.slice(1)}`;
      const isTenant = tenantModels.has(delegate);
      if (model.organizationColumn && !isTenant) {
        problems.push(
          `${model.model} tiene organizationId pero no está en TENANT_SCOPED_MODELS (sin políticas)`,
        );
      }
      if (isTenant) {
        if (!table.rls) problems.push(`${model.table}: RLS desactivado`);
        if (!table.force) problems.push(`${model.table}: falta FORCE ROW LEVEL SECURITY`);
        if (table.policies.length === 0) problems.push(`${model.table}: sin políticas`);
        const usesContext = table.policies.some(
          (p) => /current_org|current_user/.test(p.qual) || /current_org|current_user/.test(p.withCheck),
        );
        if (table.policies.length > 0 && !usesContext) {
          problems.push(`${model.table}: ninguna política usa el contexto (app.current_org/current_user)`);
        }
        rows.push(
          `| ${model.table} | ${model.model} | tenant | ${table.rls} | ${table.force} | ${table.policies.length} |`,
        );
      } else if (GLOBAL_TABLES[model.table]) {
        rows.push(`| ${model.table} | ${model.model} | global (${GLOBAL_TABLES[model.table]}) | – | – | – |`);
      } else {
        problems.push(
          `${model.model} (${model.table}) no está clasificado: añade su política RLS o justifícalo en GLOBAL_TABLES`,
        );
        rows.push(`| ${model.table} | ${model.model} | SIN CLASIFICAR | – | – | – |`);
      }
    }

    for (const table of state.keys()) {
      const known = models.some((m) => m.table === table) || IGNORED_TABLES.has(table);
      if (!known) {
        problems.push(`La tabla "${table}" existe en la base pero no en el schema Prisma`);
      }
    }

    // `RLS_RUNTIME_ROLE` permite comprobar otro rol; por defecto es el de runtime de `.env`.
    const runtimeRole =
      process.env["RLS_RUNTIME_ROLE"]?.trim() || process.env["DB_RUNTIME_USER"]?.trim() || "app_runtime";
    if (runtimeRole) {
      const [role] = await prisma.$queryRaw<
        { rolsuper: boolean; rolbypassrls: boolean; owned: number }[]
      >`
        SELECT r.rolsuper, r.rolbypassrls,
               (SELECT count(*)::int
                  FROM pg_class c
                  JOIN pg_namespace n ON n.oid = c.relnamespace
                  JOIN pg_roles o ON o.oid = c.relowner
                 WHERE n.nspname = 'public' AND c.relrowsecurity AND o.rolname = r.rolname) AS owned
        FROM pg_roles r WHERE r.rolname = ${runtimeRole}
      `;
      if (!role) {
        problems.push(`El rol de runtime "${runtimeRole}" no existe`);
      } else {
        if (role.rolsuper) problems.push("El rol de runtime es superusuario");
        if (role.rolbypassrls) problems.push("El rol de runtime tiene BYPASSRLS");
        if (role.owned > 0) {
          problems.push(`El rol de runtime es propietario de ${role.owned} tablas protegidas`);
        }
      }
    }

    console.log(rows.join("\n"));
    if (problems.length > 0) {
      console.error("\nCobertura RLS incompleta:");
      for (const problem of problems) {
        console.error(`- ${problem}`);
      }
      process.exitCode = 1;
      return;
    }
    console.log(
      `\nCobertura RLS correcta: ${models.length} modelos clasificados, ` +
        `${[...state.values()].filter((t) => t.rls && t.force).length} tablas con RLS y FORCE.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

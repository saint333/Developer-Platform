import { execSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

/**
 * Estado real de las migraciones (AUD-001). Se consulta con el comando público de Prisma, que usa
 * la misma configuración y el mismo `DATABASE_URL` que `prisma migrate deploy`; no se deduce de
 * `platform.lock.json` ni de los archivos presentes. Si no se puede determinar, `known` es false.
 */
export interface DatabaseMigrationState {
  readonly known: boolean;
  /** Migraciones locales registradas como aplicadas y completadas. */
  readonly applied: readonly string[];
  /** Migraciones locales que la base todavía no ha aplicado. */
  readonly pending: readonly string[];
  readonly error: string | null;
}

export type MigrationStateReader = (root: string) => DatabaseMigrationState;

const MIGRATION_NAME = /^(\d{12,}_[A-Za-z0-9_]+)$/;

export function localMigrationNames(root: string): string[] {
  const dir = join(root, "apps/api/prisma/migrations");
  if (!existsSync(dir)) {
    return [];
  }
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

function outputOf(error: unknown): string {
  if (!error || typeof error !== "object") {
    return "";
  }
  const record = error as { stdout?: unknown; stderr?: unknown; message?: unknown };
  return [record.stdout, record.stderr, record.message]
    .filter((value): value is string | Buffer => value instanceof Buffer || typeof value === "string")
    .map((value) => value.toString())
    .join("\n");
}

function parseStatus(root: string, output: string): DatabaseMigrationState {
  if (/applied to the database but missing from the local migrations/i.test(output)) {
    return {
      known: false,
      applied: [],
      pending: [],
      error:
        "La base contiene migraciones que no existen en el proyecto; no se puede calcular el estado de forma segura.",
    };
  }
  if (
    /(?:migration(?:s)?\s+(?:failed|failure)|failed\s+migrations?|P3009|P3018|error\s+applying\s+migration)/i.test(
      output,
    ) &&
    !/have not yet been applied/i.test(output)
  ) {
    return {
      known: false,
      applied: [],
      pending: [],
      error: "Prisma informa de una migración fallida o de un error al consultar el estado.",
    };
  }

  const local = localMigrationNames(root);
  const isPendingList = /Following migrations have not yet been applied:/i.test(output);
  const isUpToDate = /Database schema is up to date!|No migration found in prisma\/migrations/i.test(
    output,
  );
  if (!isPendingList && !isUpToDate) {
    return {
      known: false,
      applied: [],
      pending: [],
      error: "No se reconoce la salida de `prisma migrate status`; se trata como estado desconocido.",
    };
  }

  const pending = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .map((line) => MIGRATION_NAME.exec(line)?.[1])
    .filter((name): name is string => Boolean(name));
  if (isPendingList && pending.length === 0) {
    return {
      known: false,
      applied: [],
      pending: [],
      error: "Prisma indica migraciones pendientes pero no se pudo leer ningún nombre.",
    };
  }

  const pendingSet = new Set(pending);
  return {
    known: true,
    applied: local.filter((name) => !pendingSet.has(name)),
    pending,
    error: null,
  };
}

/**
 * Consulta `prisma migrate status` dentro de `apps/api`. En una aplicación generada el comando
 * hereda `.env`; en un entorno de CI puede usarse `DATABASE_URL` directamente. Si no hay base
 * configurada no se inventa un estado: se devuelve `known: false`.
 */
export function readDatabaseMigrationState(root: string): DatabaseMigrationState {
  const apiDir = join(root, "apps/api");
  if (!existsSync(join(apiDir, "prisma/schema.prisma"))) {
    return {
      known: false,
      applied: [],
      pending: [],
      error: "No se encuentra apps/api/prisma/schema.prisma.",
    };
  }
  if (!process.env["DATABASE_URL"] && !existsSync(join(root, ".env"))) {
    return {
      known: false,
      applied: [],
      pending: [],
      error: "No hay DATABASE_URL ni .env: no se puede consultar el estado real de la base.",
    };
  }

  try {
    const output = execSync("pnpm --filter ./apps/api exec prisma migrate status", {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return parseStatus(root, output);
  } catch (error) {
    const output = outputOf(error);
    const parsed = parseStatus(root, output);
    if (parsed.known) {
      return parsed;
    }
    return {
      ...parsed,
      error: `${parsed.error ?? "No se pudo consultar la base."} ${
        output.split(/\r?\n/).filter(Boolean).slice(-3).join(" ")
      }`.trim(),
    };
  }
}

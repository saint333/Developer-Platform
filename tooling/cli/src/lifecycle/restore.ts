import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { basename, dirname, resolve } from "node:path";
import { validateBackup, type BackupFormat, type BackupValidation } from "./backup.js";

/**
 * Verificación real de una copia de seguridad (AUD-005): además de reconocer el formato, restaura
 * en una base de datos temporal aislada y comprueba que el esquema resultante existe.
 *
 * - Usa `pg_restore`/`psql` del host cuando están disponibles.
 * - Si no lo están y Docker funciona, usa un contenedor `postgres:17-alpine` efímero.
 * - Nunca restaura sobre la base de la aplicación ni borra copias.
 * - La base temporal tiene un nombre único y se elimina siempre en `finally`.
 *
 * Si no hay herramientas, base de datos o la restauración falla, `restoreVerified` es false y el
 * llamador debe bloquear la operación destructiva.
 */

export interface CommandResult {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
  readonly error: string | null;
}

export interface CommandRunner {
  run(
    command: string,
    args: readonly string[],
    options?: { readonly env?: Record<string, string> },
  ): CommandResult;
}

export type RestoreBackend = "native" | "docker" | "none";
export type RestoreBackendOption = RestoreBackend | "auto";

export interface RestoreEvidence {
  readonly backend: RestoreBackend;
  readonly database: string;
  readonly tables: number;
  readonly migrations: number;
  readonly cleanedUp: boolean;
  readonly cleanupError: string | null;
}

export interface RestoreVerification extends BackupValidation {
  readonly evidence: RestoreEvidence | null;
}

export interface RestoreOptions {
  /** URL de la base de la aplicación; solo se usa para derivar el servidor y crear otra base. */
  readonly databaseUrl?: string;
  /** Inyectable en pruebas. */
  readonly runner?: CommandRunner;
  /** Inyectable en pruebas: `native`, `docker` o automático. */
  readonly backend?: RestoreBackendOption;
  /** Inyectable en pruebas: nombre de la base temporal. */
  readonly databaseName?: string;
  /** Número mínimo de migraciones registradas que debe contener la copia. */
  readonly expectedMigrations?: number;
}

interface DatabaseTarget {
  readonly url: string;
  readonly maintenanceUrl: string;
  readonly host: string;
  readonly port: string;
  readonly user: string;
  readonly password: string;
  readonly database: string;
}

const CONTAINER_IMAGE = "postgres:17-alpine";
const SAFE_IDENTIFIER = /^[a-z0-9_]+$/;

const defaultRunner: CommandRunner = {
  run(command, args, options = {}) {
    const result = spawnSync(command, [...args], {
      encoding: "utf8",
      env: { ...process.env, ...options.env },
      stdio: ["ignore", "pipe", "pipe"],
    });
    return {
      status: result.status ?? -1,
      stdout: result.error ? "" : result.stdout,
      stderr: result.error ? "" : result.stderr,
      error: result.error ? result.error.message : null,
    };
  },
};

function hasCommand(runner: CommandRunner, command: string, args: readonly string[]): boolean {
  const result = runner.run(command, args);
  return result.error === null && result.status === 0;
}

export function detectBackend(
  runner: CommandRunner,
  requested: RestoreBackendOption = "auto",
): RestoreBackend {
  if (requested !== "auto" && requested !== "none") {
    return requested;
  }
  const native =
    hasCommand(runner, "pg_restore", ["--version"]) && hasCommand(runner, "psql", ["--version"]);
  if (native) {
    return "native";
  }
  if (hasCommand(runner, "docker", ["info"])) {
    return "docker";
  }
  return "none";
}

/** Extrae los datos de conexión y una URL de mantenimiento sin el `?schema=` que libpq no acepta. */
export function parseDatabaseUrl(raw: string): DatabaseTarget | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "postgresql:" && url.protocol !== "postgres:") {
    return null;
  }
  const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (!database) {
    return null;
  }
  const maintenance = new URL(url.toString());
  maintenance.pathname = "/postgres";
  maintenance.search = "";
  const port = url.port || "5432";
  return {
    url: `${url.protocol}//${url.username}:${url.password}@${url.host}/${database}`,
    maintenanceUrl: maintenance.toString().replace(/\/$/, ""),
    host: url.hostname,
    port,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database,
  };
}

function tail(text: string, lines = 6): string {
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .slice(-lines)
    .join(" ");
}

interface BackendCommands {
  readonly sql: (url: string, sql: string) => CommandResult;
  readonly restore: (format: BackupFormat, path: string, url: string) => CommandResult;
  readonly list: (path: string) => CommandResult;
}

function containerTarget(target: DatabaseTarget): string {
  const host = ["localhost", "127.0.0.1", "::1"].includes(target.host)
    ? "host.docker.internal"
    : target.host;
  const credentials = target.password
    ? `${encodeURIComponent(target.user)}:${encodeURIComponent(target.password)}@`
    : `${encodeURIComponent(target.user)}@`;
  return `postgresql://${credentials}${host}:${target.port}/${target.database}`;
}

function dockerArgs(mount: string | null, target: DatabaseTarget): string[] {
  const args = ["run", "--rm", "--add-host", "host.docker.internal:host-gateway"];
  if (target.password) {
    args.push("-e", "PGPASSWORD");
  }
  if (mount) {
    args.push("-v", `${mount}:/backup:ro`);
  }
  args.push(CONTAINER_IMAGE);
  return args;
}

function commandsFor(backend: RestoreBackend, target: DatabaseTarget, runner: CommandRunner): BackendCommands {
  const env: Record<string, string> = target.password ? { PGPASSWORD: target.password } : {};

  if (backend === "docker") {
    const mountFor = (path: string): string => resolve(dirname(path)).replaceAll("\\", "/");
    const inside = (path: string): string => `/backup/${basename(path)}`;
    return {
      sql: (url, sql) =>
        runner.run("docker", [...dockerArgs(null, target), "psql", url, "-v", "ON_ERROR_STOP=1", "-tAc", sql], {
          env,
        }),
      restore: (format, path, url) => {
        const mount = mountFor(path);
        if (format === "plain-sql") {
          return runner.run(
            "docker",
            [...dockerArgs(mount, target), "psql", url, "-v", "ON_ERROR_STOP=1", "-f", inside(path)],
            { env },
          );
        }
        return runner.run(
          "docker",
          [
            ...dockerArgs(mount, target),
            "pg_restore",
            "--no-owner",
            "--no-privileges",
            "--exit-on-error",
            "-d",
            url,
            inside(path),
          ],
          { env },
        );
      },
      list: (path) =>
        runner.run("docker", [
          ...dockerArgs(mountFor(path), target),
          "pg_restore",
          "--list",
          inside(path),
        ]),
    };
  }

  return {
    sql: (url, sql) => runner.run("psql", [url, "-v", "ON_ERROR_STOP=1", "-tAc", sql], { env }),
    restore: (format, path, url) =>
      format === "plain-sql"
        ? runner.run("psql", [url, "-v", "ON_ERROR_STOP=1", "-f", path], { env })
        : runner.run(
            "pg_restore",
            ["--no-owner", "--no-privileges", "--exit-on-error", "-d", url, path],
            { env },
          ),
    list: (path) => runner.run("pg_restore", ["--list", path]),
  };
}

function failure(
  format: BackupFormat,
  detail: string,
  evidence: RestoreEvidence | null = null,
): RestoreVerification {
  return { ok: false, format, restoreVerified: false, detail, evidence };
}

/** Copia legible, pero el entorno no permite demostrar la restauración. */
function unverified(format: BackupFormat, detail: string): RestoreVerification {
  return { ok: true, format, restoreVerified: false, detail, evidence: null };
}

function numberFrom(result: CommandResult): number {
  const value = Number.parseInt(result.stdout.trim(), 10);
  return Number.isFinite(value) ? value : 0;
}

function executeRestore(
  path: string,
  format: BackupFormat,
  target: DatabaseTarget,
  database: string,
  backend: RestoreBackend,
  runner: CommandRunner,
  expectedMigrations: number,
): RestoreVerification {
  const commands = commandsFor(backend, target, runner);
  // Dentro de un contenedor, `localhost` es el propio contenedor: hay que apuntar al host.
  const connect = (url: string): string => {
    if (backend !== "docker") {
      return url;
    }
    const parsed = parseDatabaseUrl(url);
    return parsed ? containerTarget(parsed) : url;
  };
  const maintenanceUrl = connect(target.maintenanceUrl);
  const temporaryUrl = connect(
    (() => {
      const url = new URL(target.url);
      url.pathname = `/${database}`;
      url.search = "";
      return url.toString().replace(/\/$/, "");
    })(),
  );

  let created = false;
  let evidence: RestoreEvidence = {
    backend,
    database,
    tables: 0,
    migrations: 0,
    cleanedUp: false,
    cleanupError: null,
  };
  const cleanup = (): void => {
    if (!created) {
      return;
    }
    const dropped = commands.sql(
      maintenanceUrl,
      `DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`,
    );
    evidence = {
      ...evidence,
      cleanedUp: dropped.error === null && dropped.status === 0,
      cleanupError: dropped.error ?? (dropped.status === 0 ? null : tail(dropped.stderr)),
    };
  };

  const attempt = (): RestoreVerification => {
    const createdResult = commands.sql(maintenanceUrl, `CREATE DATABASE "${database}"`);
    if (createdResult.error || createdResult.status !== 0) {
      return {
        ok: true,
        format,
        restoreVerified: false,
        detail: `La copia es legible, pero no se pudo crear la base temporal ${database}: ${
          createdResult.error ?? tail(createdResult.stderr)
        }`,
        evidence,
      };
    }
    created = true;

    const restored = commands.restore(format, path, temporaryUrl);
    if (restored.error || restored.status !== 0) {
      return failure(
        format,
        `La restauración en ${database} falló: ${restored.error ?? tail(restored.stderr)}`,
        evidence,
      );
    }

    const tables = commands.sql(
      temporaryUrl,
      "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'",
    );
    const tablesCount = numberFrom(tables);
    if (tables.error || tables.status !== 0 || tablesCount === 0) {
      return failure(
        format,
        tables.error || tables.status !== 0
          ? `No se pudo comprobar el esquema restaurado: ${tables.error ?? tail(tables.stderr)}`
          : "La copia no restauró ninguna tabla en el esquema public.",
        { ...evidence, tables: tablesCount },
      );
    }

    const migrationsResult = commands.sql(
      temporaryUrl,
      "SELECT CASE WHEN to_regclass('public._prisma_migrations') IS NULL THEN 0 " +
        "ELSE (SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL) END",
    );
    const migrations = numberFrom(migrationsResult);
    if (migrationsResult.error || migrationsResult.status !== 0) {
      return failure(
        format,
        `La copia no contiene un historial de migraciones legible: ${
          migrationsResult.error ?? tail(migrationsResult.stderr)
        }`,
        { ...evidence, tables: tablesCount },
      );
    }
    if (expectedMigrations > 0 && migrations < expectedMigrations) {
      return failure(
        format,
        `La copia contiene ${String(migrations)} migraciones aplicadas; se esperaban al menos ${String(
          expectedMigrations,
        )}.`,
        { ...evidence, tables: tablesCount, migrations },
      );
    }

    evidence = { ...evidence, tables: tablesCount, migrations };
    return {
      ok: true,
      format,
      restoreVerified: true,
      detail: `Restauración verificada en la base temporal ${database} (${String(
        tablesCount,
      )} tablas, ${String(migrations)} migraciones aplicadas).`,
      evidence,
    };
  };

  // La limpieza ocurre después de construir el resultado: se fusiona la evidencia final para no
  // perder el estado real del borrado de la base temporal.
  let result: RestoreVerification;
  try {
    result = attempt();
  } finally {
    cleanup();
  }
  return {
    ...result,
    evidence: result.evidence
      ? { ...result.evidence, cleanedUp: evidence.cleanedUp, cleanupError: evidence.cleanupError }
      : null,
  };
}

/**
 * Restaura la copia en una base temporal y valida el resultado. Devuelve `restoreVerified: false`
 * con un motivo concreto si no puede hacerlo: el `upgrade` bloquea entonces la migración destructiva.
 */
export function verifyBackupByRestore(
  path: string,
  options: RestoreOptions = {},
): RestoreVerification {
  const runner = options.runner ?? defaultRunner;
  const backend = detectBackend(runner, options.backend ?? "auto");

  // Sin base de datos o sin herramientas no hay restauración posible: se informa antes de
  // intentar leer el índice con un cliente que no existe.
  const target = options.databaseUrl ? parseDatabaseUrl(options.databaseUrl) : null;
  const backendBlocked =
    !options.databaseUrl
      ? "No hay DATABASE_URL ni --database-url: no se puede crear una base temporal para verificar la restauración."
      : !target
        ? "La URL de base de datos no es válida; se esperaba postgresql://usuario:clave@host:puerto/base."
        : backend === "none"
          ? "No hay pg_restore/psql ni Docker: no se puede verificar una restauración real."
          : null;

  // El formato se valida siempre que sea posible; sin herramientas se reconoce por cabecera.
  const commands = target && backend !== "none" ? commandsFor(backend, target, runner) : null;
  const format = validateBackup(path, {
    structuralOnly: commands === null,
    ...(commands
      ? {
          runList: (value: string) => {
            const listed = commands.list(value);
            return {
              ok: listed.error === null && listed.status === 0,
              error: tail(listed.stderr) || null,
            };
          },
        }
      : {}),
  });

  if (!format.ok) {
    return { ...format, evidence: null };
  }
  if (backendBlocked) {
    return unverified(format.format, backendBlocked);
  }
  if (!target) {
    return unverified(format.format, "No hay una base de datos válida para verificar la copia.");
  }

  const database =
    options.databaseName ??
    `saint333_verify_${randomBytes(5).toString("hex")}`.toLowerCase();
  if (!SAFE_IDENTIFIER.test(database)) {
    return unverified(format.format, `Nombre de base temporal inválido: ${database}.`);
  }
  if (database === target.database) {
    return unverified(
      format.format,
      "La base temporal coincide con la base de la aplicación; se rechaza restaurar sobre ella y no se verificó la copia.",
    );
  }

  return executeRestore(
    path,
    format.format,
    target,
    database,
    backend,
    runner,
    options.expectedMigrations ?? 0,
  );
}

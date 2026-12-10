import { execSync } from "node:child_process";
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { splitSqlStatements } from "../generation/migrations.js";
import { collectPlan, type CollectedPlan, type DiffOptions } from "./diff.js";
import { listProjectFiles } from "./detect.js";
import { sha256 } from "./hash.js";
import { BASELINE_DIR, LOCK_FILE, buildLock, isMetadataPath, serializeLock } from "./lock.js";
import { parseSemver } from "./semver.js";

/**
 * `saint333 upgrade`: aplica el plan de tres vías de forma que nunca se pierde trabajo (Fase 6,
 * ADR 034–036).
 *
 * Reglas:
 * - Solo se escriben los casos seguros (`apply`, `delete`). Un conflicto deja el archivo intacto y
 *   la versión de la plataforma en `<ruta>.platform-new` para revisarla a mano.
 * - Antes de tocar nada se copia el original a `.platform/backup/<marca>/` y se escribe un journal.
 *   Si algo falla a mitad, se restaura desde la copia: el árbol queda como estaba.
 * - `platform.lock.json` y la línea base se recalculan al final con el contenido real del proyecto.
 * - Cada operación deja una línea en `.platform/history.log`.
 */

export const BACKUP_DIR = ".platform/backup";
export const HISTORY_FILE = ".platform/history.log";
export const JOURNAL_FILE = ".platform/journal.json";
export const NEW_SUFFIX = ".platform-new";

export type UpgradeOutcome =
  | "up-to-date"
  | "applied"
  | "conflicts"
  | "incompatible"
  | "destructive-blocked"
  | "migration-failed"
  | "post-step-failed"
  | "rolled-back";

export interface UpgradeOptions {
  /** Ejecuta las migraciones pendientes (`pnpm db:deploy`). */
  readonly migrate?: boolean;
  /** Copia de seguridad existente que autoriza una migración destructiva (F5). */
  readonly backup?: string;
  /** Autoriza explícitamente una migración destructiva sin copia (F5). */
  readonly allowDestructive?: boolean;
  /** Inyectable en pruebas: por defecto ejecuta `pnpm db:deploy`. */
  readonly runMigrations?: (root: string) => void;
  /** Inyectable en pruebas: por defecto ejecuta `pnpm db:generate`. */
  readonly runGenerate?: (root: string) => void;
  /** Inyectable en pruebas: por defecto ejecuta `pnpm db:sync-permissions`. */
  readonly runSyncPermissions?: (root: string) => void;
  /** Inyectable en pruebas: por defecto compara la base con el esquema. */
  readonly runSchemaCheck?: (root: string) => void;
  /** Inyectable en pruebas: por defecto escribe con temporal + rename. */
  readonly write?: (root: string, path: string, content: string) => void;
}

export interface UpgradeResult {
  readonly outcome: UpgradeOutcome;
  readonly fromVersion: string;
  readonly toVersion: string;
  readonly applied: readonly string[];
  readonly deleted: readonly string[];
  readonly conflicts: readonly string[];
  readonly pendingMigrations: readonly string[];
  readonly migrated: boolean;
  readonly backupDir: string | null;
  readonly message: string | null;
  readonly warnings: readonly string[];
}

interface JournalEntry {
  readonly path: string;
  readonly existed: boolean;
}

function writeAtomic(root: string, path: string, content: string): void {
  const absolute = join(root, path);
  mkdirSync(dirname(absolute), { recursive: true });
  const temporary = `${absolute}.platform-tmp`;
  writeFileSync(temporary, content, "utf8");
  renameSync(temporary, absolute);
}

function readText(path: string): string {
  return readFileSync(path, "utf8").replace(/\r\n/g, "\n");
}

function stamp(): string {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

const MIGRATION_PATH = /^apps\/api\/prisma\/migrations\/([^/]+)\/migration\.sql$/;

/** Migraciones del destino que la aplicación todavía no tiene (las descartadas no cuentan). */
function pendingMigrations(plan: CollectedPlan): string[] {
  const applied = new Set(plan.lock.database.migrations);
  const names = new Set<string>();
  for (const path of plan.latest.keys()) {
    const match = MIGRATION_PATH.exec(path);
    if (match?.[1]) {
      names.add(match[1]);
    }
  }
  return [...names].filter((name) => !applied.has(name)).sort();
}

/** Operaciones que pueden destruir datos y exigen una copia de seguridad (F5). */
const DESTRUCTIVE_PATTERNS: readonly { readonly pattern: RegExp; readonly label: string }[] = [
  { pattern: /\bDROP\s+TABLE\b/i, label: "DROP TABLE" },
  { pattern: /\bDROP\s+COLUMN\b/i, label: "DROP COLUMN" },
  { pattern: /\bTRUNCATE\b/i, label: "TRUNCATE" },
  { pattern: /\bDELETE\s+FROM\b/i, label: "DELETE FROM" },
  {
    pattern: /\bALTER\s+COLUMN\s+\S+\s+(?:SET\s+DATA\s+)?TYPE\b/i,
    label: "ALTER COLUMN TYPE",
  },
];

/** Sentencias destructivas de un SQL, con su etiqueta. */
export function destructiveStatements(sql: string): string[] {
  const found: string[] = [];
  for (const chunk of splitSqlStatements(sql)) {
    if (!chunk.terminated) {
      continue;
    }
    for (const { pattern, label } of DESTRUCTIVE_PATTERNS) {
      if (pattern.test(chunk.text)) {
        found.push(label);
        break;
      }
    }
  }
  return found;
}

/** Migraciones pendientes que contienen operaciones destructivas. */
function destructiveMigrations(
  plan: CollectedPlan,
  pending: readonly string[],
): { name: string; operations: string[] }[] {
  const result: { name: string; operations: string[] }[] = [];
  for (const name of pending) {
    const sql = plan.latest.get(`apps/api/prisma/migrations/${name}/migration.sql`);
    if (!sql) {
      continue;
    }
    const operations = destructiveStatements(sql);
    if (operations.length > 0) {
      result.push({ name, operations: [...new Set(operations)] });
    }
  }
  return result;
}

export interface ApplyOptions extends UpgradeOptions {
  readonly allowMajor?: boolean;
}

/**
 * Aplica un plan ya calculado. Separado de `upgradeApp` para poder probar los casos de escritura,
 * copia y restauración sin depender de una etiqueta real del repositorio.
 */
export function applyUpgrade(
  root: string,
  plan: CollectedPlan,
  options: ApplyOptions = {},
): UpgradeResult {
  const fromVersion = plan.lock.platform.version;
  const toVersion = plan.targetVersion;
  const pending = pendingMigrations(plan);
  const applied = plan.entries.filter((entry) => entry.kind === "apply").map((entry) => entry.path);
  const deleted = plan.entries.filter((entry) => entry.kind === "delete").map((entry) => entry.path);
  const conflicts = plan.entries
    .filter((entry) => entry.kind === "conflict")
    .map((entry) => entry.path);

  const base = {
    fromVersion,
    toVersion,
    applied,
    deleted,
    conflicts,
    pendingMigrations: pending,
    migrated: false,
    backupDir: null,
    message: null,
    warnings: [] as string[],
  } satisfies Omit<UpgradeResult, "outcome">;

  const from = parseSemver(fromVersion);
  const to = parseSemver(toVersion);
  if (from && to && to.major > from.major && !options.allowMajor) {
    return {
      ...base,
      applied: [],
      deleted: [],
      conflicts: [],
      pendingMigrations: [],
      outcome: "incompatible",
      message: `La versión destino ${toVersion} cambia de major respecto a ${fromVersion}. Revisa las notas y repite con --allow-major. No se escribió nada.`,
    };
  }

  // Una línea base antigua (registrada con el contenido local en vez del de la plataforma) se
  // reescribe aunque no haya archivos que aplicar: si no, el siguiente merge tomaría la
  // modificación del desarrollador como ancestro y la sobrescribiría.
  const baselineStale = plan.entries.some(
    (entry) =>
      (entry.kind === "keep-local" || entry.kind === "keep-deleted") &&
      plan.lock.files[entry.path]?.owner !== "user-owned" &&
      sha256(plan.latest.get(entry.path) ?? "") !== plan.lock.files[entry.path]?.sha256,
  );

  if (
    applied.length === 0 &&
    deleted.length === 0 &&
    conflicts.length === 0 &&
    pending.length === 0 &&
    !baselineStale
  ) {
    return { ...base, outcome: "up-to-date" };
  }

  // F5: una migración destructiva exige copia de seguridad o autorización explícita. Se comprueba
  // antes de escribir nada, para que un rechazo deje el árbol exactamente como estaba.
  const destructive = options.migrate === true ? destructiveMigrations(plan, pending) : [];
  const warnings: string[] = [];
  if (destructive.length > 0) {
    const detail = destructive
      .map((entry) => `  - ${entry.name}: ${entry.operations.join(", ")}`)
      .join("\n");
    let authorized = options.allowDestructive === true;
    if (options.backup) {
      const backupPath = resolve(options.backup);
      if (!existsSync(backupPath) || statSync(backupPath).size === 0) {
        return {
          ...base,
          applied: [],
          deleted: [],
          conflicts: [],
          pendingMigrations: [],
          outcome: "destructive-blocked",
          message: `La copia de seguridad indicada no existe o está vacía: ${options.backup}. No se escribió nada.`,
        };
      }
      authorized = true;
      warnings.push(`Copia de seguridad declarada: ${options.backup}.`);
    }
    if (!authorized) {
      return {
        ...base,
        applied: [],
        deleted: [],
        conflicts: [],
        pendingMigrations: [],
        outcome: "destructive-blocked",
        message:
          `Las migraciones pendientes contienen operaciones destructivas:\n${detail}\n` +
          "Crea una copia con `pg_dump \"$DATABASE_URL\" -Fc -f copia.dump` y repite con `--backup=copia.dump`, " +
          "o pasa `--allow-destructive` si asumes el riesgo. No se escribió nada.",
      };
    }
    warnings.push(`Migraciones destructivas autorizadas:\n${detail}`);
  }

  const write = options.write ?? writeAtomic;
  const backupDir = join(root, BACKUP_DIR, stamp());
  const journal: JournalEntry[] = [];

  for (const path of [...applied, ...deleted]) {
    const absolute = join(root, path);
    const existed = existsSync(absolute);
    if (existed) {
      const destination = join(backupDir, path);
      mkdirSync(dirname(destination), { recursive: true });
      cpSync(absolute, destination);
    }
    journal.push({ path, existed });
  }

  const journalPath = join(root, JOURNAL_FILE);
  mkdirSync(dirname(journalPath), { recursive: true });
  writeFileSync(
    journalPath,
    `${JSON.stringify({ from: fromVersion, to: toVersion, backup: BACKUP_DIR, entries: journal }, null, 2)}\n`,
  );

  try {
    for (const path of applied) {
      write(root, path, plan.latest.get(path) ?? "");
    }
    for (const path of deleted) {
      rmSync(join(root, path), { force: true });
    }
  } catch (error) {
    // Restauración: el árbol tiene que quedar exactamente como estaba.
    for (const entry of journal) {
      const target = join(root, entry.path);
      if (entry.existed) {
        cpSync(join(backupDir, entry.path), target);
      } else {
        rmSync(target, { force: true });
      }
    }
    rmSync(journalPath, { force: true });
    return {
      ...base,
      outcome: "rolled-back",
      backupDir,
      message: `Fallo al escribir (${error instanceof Error ? error.message : "error desconocido"}). Se restauró el árbol desde la copia.`,
    };
  }

  // Conflictos: la plataforma deja su versión al lado para revisar; el archivo real no se toca.
  for (const path of conflicts) {
    const next = plan.latest.get(path);
    if (next !== undefined) {
      write(root, `${path}${NEW_SUFFIX}`, next);
    }
  }

  const finalFiles = listProjectFiles(root)
    .filter((path) => !isMetadataPath(path))
    .map((path) => ({ path, content: readText(join(root, path)) }));
  const schemaContent =
    finalFiles.find((file) => file.path === "apps/api/prisma/schema.prisma")?.content ?? "";
  // La línea base guarda la versión de la **plataforma**, no el estado local: así el siguiente
  // upgrade distingue una modificación del desarrollador (keep-local) de una actualización de la
  // plataforma, en lugar de tomar lo modificado como nuevo ancestro y sobrescribirlo.
  const lockFiles = new Map<string, string>();
  for (const [path, content] of plan.latest) {
    if (!isMetadataPath(path)) {
      lockFiles.set(path, content);
    }
  }
  for (const file of finalFiles) {
    if (!lockFiles.has(file.path)) {
      lockFiles.set(file.path, file.content);
    }
  }

  const built = buildLock({
    generatedAt: new Date().toISOString(),
    template: plan.targetLock.template,
    tenancyMode: plan.targetLock.tenancyMode,
    modules: Object.entries(plan.targetLock.modules).map(([id, module]) => ({
      id,
      version: module.version,
    })),
    packages: plan.targetLock.packages,
    // Las migraciones reales del proyecto: incluye las que se conservan y excluye las que ya
    // cubría el historial local (ADR 037).
    migrations: finalFiles
      .map((file) => MIGRATION_PATH.exec(file.path)?.[1])
      .filter((name): name is string => Boolean(name))
      .sort(),
    schemaContent,
    files: [...lockFiles].map(([path, content]) => ({ path, content })),
  });
  built.lock.platform.version = toVersion;
  write(root, LOCK_FILE, serializeLock(built.lock));

  // Línea base: se escriben los blobs usados y se borran los que ya no referencia el lock.
  const blobsDir = join(root, BASELINE_DIR);
  const wanted = new Set(
    built.baseline.map((blob) => blob.path.slice(`${BASELINE_DIR}/`.length)),
  );
  if (existsSync(blobsDir)) {
    for (const entry of readdirSync(blobsDir)) {
      if (!wanted.has(entry)) {
        rmSync(join(blobsDir, entry), { force: true });
      }
    }
  }
  for (const blob of built.baseline) {
    write(root, blob.path, blob.content);
  }

  appendFileSync(
    join(root, HISTORY_FILE),
    `${new Date().toISOString()} ${fromVersion} -> ${toVersion} aplicados=${String(applied.length)} eliminados=${String(deleted.length)} conflictos=${String(conflicts.length)} migraciones=${String(pending.length)}\n`,
  );
  rmSync(journalPath, { force: true });

  let migrated = false;
  if (pending.length > 0 && options.migrate === true) {
    try {
      (options.runMigrations ?? runDeploy)(root);
      migrated = true;
    } catch (error) {
      return {
        ...base,
        outcome: "migration-failed",
        migrated: false,
        backupDir,
        warnings,
        message:
          `La migración falló (${error instanceof Error ? error.message : "error desconocido"}). ` +
          "Los archivos de código están aplicados. No hay rollback automático de la base: " +
          "restaura desde la copia que indicaste con --backup (pg_restore) y revisa las migraciones antes de reintentar. " +
          `Copia de los archivos modificados: ${backupDir}.`,
      };
    }
    // Prisma registra la migración como aplicada aunque el esquema no coincida. Se compara la base
    // real con el esquema antes de declarar el éxito (F1/F5).
    try {
      (options.runSchemaCheck ?? runSchemaCheck)(root);
    } catch (error) {
      return {
        ...base,
        outcome: "migration-failed",
        migrated: true,
        backupDir,
        warnings,
        message:
          `La base de datos no coincide con el esquema después de migrar ` +
          `(${error instanceof Error ? error.message : "error desconocido"}). ` +
          "No se declara la actualización como correcta. Revisa las migraciones y, si hace falta, " +
          "restaura la base desde la copia indicada con --backup (pg_restore). " +
          `Copia de los archivos modificados: ${backupDir}.`,
      };
    }
  }

  // F2: el cliente Prisma se regenera solo cuando el esquema o las migraciones cambiaron. Sin
  // dependencias instaladas se avisa: `pnpm install` ejecuta `prisma generate` por postinstall.
  const schemaChanged = sha256(schemaContent) !== plan.lock.database.schemaHash;
  const needsGenerate = pending.length > 0 || schemaChanged;
  const hasDependencies = existsSync(join(root, "node_modules"));
  if (needsGenerate && hasDependencies) {
    try {
      (options.runGenerate ?? runGenerate)(root);
      warnings.push("Cliente Prisma regenerado.");
    } catch (error) {
      return {
        ...base,
        outcome: "post-step-failed",
        migrated,
        backupDir,
        warnings,
        message:
          `El cliente Prisma no se pudo regenerar (${error instanceof Error ? error.message : "error desconocido"}). ` +
          'Los archivos están aplicados. Ejecuta "pnpm db:generate" antes de compilar.',
      };
    }
  } else if (needsGenerate) {
    warnings.push(
      "Dependencias no instaladas: ejecuta `pnpm install` (regenera el cliente Prisma) antes de compilar.",
    );
  }

  // Permisos de los módulos nuevos: proceso idempotente independiente del seed completo.
  if (migrated && hasScript(root, "db:sync-permissions")) {
    try {
      (options.runSyncPermissions ?? runSyncPermissions)(root);
      warnings.push("Permisos de los módulos sincronizados.");
    } catch (error) {
      return {
        ...base,
        outcome: "post-step-failed",
        migrated,
        backupDir,
        warnings,
        message:
          `Los permisos nuevos no se sincronizaron (${error instanceof Error ? error.message : "error desconocido"}). ` +
          'Los archivos y el esquema están aplicados. Ejecuta "pnpm db:sync-permissions".',
      };
    }
  }

  return {
    ...base,
    outcome: conflicts.length > 0 ? "conflicts" : "applied",
    migrated,
    backupDir,
    warnings,
    message:
      pending.length > 0 && !migrated
        ? `Hay ${String(pending.length)} migración(es) pendientes: revisa el plan y repite con --migrate.`
        : null,
  };
}

function hasScript(root: string, name: string): boolean {
  const file = join(root, "package.json");
  if (!existsSync(file)) {
    return false;
  }
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8")) as { scripts?: Record<string, string> };
    return typeof parsed.scripts?.[name] === "string";
  } catch {
    return false;
  }
}

function runDeploy(root: string): void {
  execSync("pnpm db:deploy", { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
}

function runGenerate(root: string): void {
  execSync("pnpm db:generate", { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
}

function runSyncPermissions(root: string): void {
  execSync("pnpm db:sync-permissions", { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
}

/**
 * Compara la base de datos con el esquema. `prisma migrate diff --exit-code` devuelve 2 cuando
 * hay diferencias; cualquier otro fallo es un problema del entorno y también se reporta.
 */
function runSchemaCheck(root: string): void {
  execSync(
    "pnpm --filter ./apps/api exec prisma migrate diff " +
      "--from-config-datasource " +
      "--to-schema prisma/schema.prisma --exit-code",
    { cwd: root, stdio: ["ignore", "pipe", "pipe"] },
  );
}

/** Calcula el plan y lo aplica. */
export function upgradeApp(
  root: string,
  options: ApplyOptions & DiffOptions = {},
): UpgradeResult {
  return applyUpgrade(root, collectPlan(root, options), options);
}

export function formatUpgradeResult(result: UpgradeResult): string {
  const lines: string[] = [];
  switch (result.outcome) {
    case "up-to-date":
      lines.push(`Ya está al día con la plataforma ${result.toVersion}.`);
      break;
    case "applied":
      lines.push(`Actualizado a la plataforma ${result.toVersion}.`);
      break;
    case "conflicts":
      lines.push(
        `Actualizado a la plataforma ${result.toVersion} con ${String(result.conflicts.length)} conflicto(s).`,
      );
      break;
    case "rolled-back":
      lines.push("Actualización abortada.");
      break;
    case "incompatible":
      lines.push(`Saltar de ${result.fromVersion} a ${result.toVersion} cambia de versión mayor.`);
      break;
    case "destructive-blocked":
      lines.push("Actualización detenida: migraciones destructivas sin autorizar.");
      break;
    case "migration-failed":
      lines.push("Actualización detenida.");
      break;
    case "post-step-failed":
      lines.push("Archivos aplicados, pero un paso posterior falló.");
      break;
  }

  // Solo se cuentan archivos cuando de verdad se escribieron (F11).
  const wroteFiles =
    result.outcome === "applied" ||
    result.outcome === "conflicts" ||
    result.outcome === "migration-failed" ||
    result.outcome === "post-step-failed";
  if (wroteFiles && result.applied.length > 0) {
    lines.push(`  ${String(result.applied.length)} archivo(s) actualizados o añadidos.`);
  }
  if (wroteFiles && result.deleted.length > 0) {
    lines.push(`  ${String(result.deleted.length)} archivo(s) eliminados.`);
  }
  if (result.conflicts.length > 0) {
    lines.push("  Conflictos sin tocar (la versión de la plataforma está en *.platform-new):");
    lines.push(...result.conflicts.map((path) => `    - ${path}`));
  }
  if (result.warnings.length > 0) {
    lines.push(...result.warnings.map((warning) => `  ${warning}`));
  }
  if (result.migrated) {
    lines.push("  Migraciones aplicadas.");
  } else if (result.pendingMigrations.length > 0) {
    lines.push("  Migraciones pendientes:");
    lines.push(...result.pendingMigrations.map((name) => `    - ${name}`));
  }
  if (result.message) {
    lines.push("", result.message);
  }
  if (result.backupDir) {
    lines.push("", `Copia de los archivos modificados: ${result.backupDir}`);
  }

  return `${lines.join("\n")}\n`;
}

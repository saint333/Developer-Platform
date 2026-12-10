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
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { collectPlan, type CollectedPlan, type DiffOptions } from "./diff.js";
import { listProjectFiles } from "./detect.js";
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
  | "migration-failed"
  | "rolled-back";

export interface UpgradeOptions {
  /** Ejecuta las migraciones pendientes (`pnpm db:deploy`). */
  readonly migrate?: boolean;
  /** Inyectable en pruebas: por defecto ejecuta `pnpm db:deploy`. */
  readonly runMigrations?: (root: string) => void;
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

function pendingMigrations(plan: CollectedPlan): string[] {
  const applied = new Set(plan.lock.database.migrations);
  return plan.targetLock.database.migrations.filter((name) => !applied.has(name));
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
  } satisfies Omit<UpgradeResult, "outcome">;

  const from = parseSemver(fromVersion);
  const to = parseSemver(toVersion);
  if (from && to && to.major > from.major && !options.allowMajor) {
    return {
      ...base,
      outcome: "incompatible",
      message: `La versión destino ${toVersion} cambia de major respecto a ${fromVersion}. Revisa las notas y repite con --allow-major. No se escribió nada.`,
    };
  }

  if (applied.length === 0 && deleted.length === 0 && conflicts.length === 0 && pending.length === 0) {
    return { ...base, outcome: "up-to-date" };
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
  const built = buildLock({
    generatedAt: new Date().toISOString(),
    template: plan.targetLock.template,
    tenancyMode: plan.targetLock.tenancyMode,
    modules: Object.entries(plan.targetLock.modules).map(([id, module]) => ({
      id,
      version: module.version,
    })),
    packages: plan.targetLock.packages,
    migrations: plan.targetLock.database.migrations,
    schemaContent,
    files: finalFiles,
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
        message:
          `La migración falló (${error instanceof Error ? error.message : "error desconocido"}). ` +
          `Los archivos están aplicados; la copia está en ${backupDir}. Recupera la base con tu pg_dump y revisa las migraciones antes de reintentar.`,
      };
    }
  }

  return {
    ...base,
    outcome: conflicts.length > 0 ? "conflicts" : "applied",
    migrated,
    backupDir,
    message:
      pending.length > 0 && !migrated
        ? `Hay ${String(pending.length)} migración(es) pendientes: revisa el plan y repite con --migrate.`
        : null,
  };
}

function runDeploy(root: string): void {
  execSync("pnpm db:deploy", { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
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
    case "migration-failed":
      lines.push("Actualización detenida.");
      break;
  }

  if (result.applied.length > 0) {
    lines.push(`  ${String(result.applied.length)} archivo(s) actualizados o añadidos.`);
  }
  if (result.deleted.length > 0) {
    lines.push(`  ${String(result.deleted.length)} archivo(s) eliminados.`);
  }
  if (result.conflicts.length > 0) {
    lines.push("  Conflictos sin tocar (la versión de la plataforma está en *.platform-new):");
    lines.push(...result.conflicts.map((path) => `    - ${path}`));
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
    lines.push("", `Copia de seguridad: ${result.backupDir}`);
  }

  return `${lines.join("\n")}\n`;
}

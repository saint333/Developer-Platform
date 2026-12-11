import { execSync } from "node:child_process";
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { GenerationError } from "../generation/paths.js";
import { writeAtomic } from "./atomic.js";
import { type BackupValidation } from "./backup.js";
import { verifyBackupByRestore, type RestoreVerification } from "./restore.js";
import { classifySql } from "./destructive.js";
import { collectPlan, type CollectedPlan, type DiffOptions } from "./diff.js";
import { listProjectFiles } from "./detect.js";
import { sha256 } from "./hash.js";
import {
  JOURNAL_FILE,
  readUpgradeJournal,
  removeUpgradeJournal,
  writeUpgradeJournal,
  type JournalEntry,
  type JournalPhase,
  type UpgradeJournal,
} from "./journal.js";
import { BASELINE_DIR, LOCK_FILE, buildLock, isMetadataPath, serializeLock } from "./lock.js";
import {
  localMigrationNames,
  readDatabaseMigrationState,
  type DatabaseMigrationState,
  type MigrationStateReader,
} from "./migration-state.js";
import { ProjectLockError, acquireProjectLock } from "./project-lock.js";
import { parseSemver } from "./semver.js";

/**
 * `saint333 upgrade`: aplica el plan de tres vías de forma que nunca se pierde trabajo (Fase 6,
 * ADR 034–037).
 *
 * Reglas:
 * - Solo se escriben los casos seguros (`apply`, `delete`). Un conflicto deja el archivo intacto y
 *   la versión de la plataforma en `<ruta>.platform-new` para revisarla a mano.
 * - El estado de las migraciones se consulta a la base con `prisma migrate status`; el lock nunca
 *   declara aplicada una migración de la que no hay evidencia.
 * - Antes de tocar archivos se copia el original, se escribe un journal y se adquiere un lock
 *   exclusivo por aplicación. El journal sobrevive a fallos de migración o de metadatos para que
 *   el operador sepa exactamente en qué fase quedó la operación.
 * - El lock y la línea base se escriben al final; si la migración falla, no se declara la
 *   actualización como completada y no se actualiza `platform.lock.json`.
 * - Cada operación completada deja una línea en `.platform/history.log`.
 */

export const BACKUP_DIR = ".platform/backup";
export const HISTORY_FILE = ".platform/history.log";
export const NEW_SUFFIX = ".platform-new";

export type UpgradeOutcome =
  | "up-to-date"
  | "applied"
  | "conflicts"
  | "incompatible"
  | "destructive-blocked"
  | "migration-failed"
  | "post-step-failed"
  | "rolled-back"
  | "locked"
  | "pending-recovery";

export interface UpgradeOptions {
  /** Ejecuta las migraciones pendientes (`pnpm db:deploy`). */
  readonly migrate?: boolean;
  /** Copia de seguridad existente que autoriza una migración destructiva (F5). */
  readonly backup?: string;
  /** Autoriza explícitamente una migración destructiva sin copia (F5). */
  readonly allowDestructive?: boolean;
  /** Base de datos del proyecto, usada para crear la base temporal de verificación (AUD-005). */
  readonly databaseUrl?: string;
  /** Migraciones mínimas que debe contener la copia restaurada. */
  readonly expectedBackupMigrations?: number;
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
  /** Inyectable en pruebas: por defecto consulta `prisma migrate status`. */
  readonly readMigrationState?: MigrationStateReader;
  /** Inyectable en pruebas: por defecto restaura el backup en una base temporal aislada. */
  readonly verifyBackup?: (path: string) => BackupValidation;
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

export interface ApplyOptions extends UpgradeOptions {
  readonly allowMajor?: boolean;
}

const MIGRATION_PATH = /^apps\/api\/prisma\/migrations\/([^/]+)\/migration\.sql$/;

/** Migraciones que existen en el proyecto o en el destino, estén o no en el lock. */
function availableMigrations(root: string, plan: CollectedPlan): string[] {
  const names = new Set(localMigrationNames(root));
  for (const path of plan.latest.keys()) {
    const match = MIGRATION_PATH.exec(path);
    if (match?.[1]) {
      names.add(match[1]);
    }
  }
  return [...names].sort();
}

/**
 * Pendientes = disponibles - aplicadas de verdad. Si la base no se puede consultar se usa el
 * lock solo como aproximación, nunca para afirmar que una migración se aplicó.
 */
function pendingMigrations(
  root: string,
  plan: CollectedPlan,
  state: DatabaseMigrationState,
): string[] {
  const applied = new Set(
    state.known ? state.applied : plan.lock.database.migrations,
  );
  return availableMigrations(root, plan).filter((name) => !applied.has(name));
}

export interface DestructiveMigration {
  readonly name: string;
  readonly operations: readonly string[];
}

/** Migraciones pendientes con operaciones destructivas, de datos o no clasificadas. */
function destructiveMigrations(
  plan: CollectedPlan,
  pending: readonly string[],
): DestructiveMigration[] {
  const result: DestructiveMigration[] = [];
  for (const name of pending) {
    const sql = plan.latest.get(`apps/api/prisma/migrations/${name}/migration.sql`);
    if (!sql) {
      continue;
    }
    const operations = [...new Set(classifySql(sql).map((finding) => finding.label))];
    if (operations.length > 0) {
      result.push({ name, operations });
    }
  }
  return result;
}

function stamp(): string {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function readText(path: string): string {
  return readFileSync(path, "utf8").replace(/\r\n/g, "\n");
}

function journalWith(
  journal: UpgradeJournal,
  phase: JournalPhase,
  error: string | null = null,
): UpgradeJournal {
  return { ...journal, phase, error, updatedAt: new Date().toISOString() };
}

function lockMigrationList(
  plan: CollectedPlan,
  state: DatabaseMigrationState,
  migrated: boolean,
  pending: readonly string[],
): string[] {
  if (state.known) {
    return [...state.applied].sort();
  }
  if (migrated) {
    return [...new Set([...plan.lock.database.migrations, ...pending])].sort();
  }
  // Sin estado real no se añaden pendientes al lock: repetir la comprobación es seguro.
  return [...plan.lock.database.migrations].sort();
}

/** Restaura el árbol desde la copia de una operación interrumpida antes de migrar. */
function restoreJournalEntries(root: string, journal: UpgradeJournal): void {
  const missingBackups = journal.entries
    .filter((entry) => entry.existed && !existsSync(join(root, journal.backup, entry.path)))
    .map((entry) => entry.path);
  if (missingBackups.length > 0) {
    throw new GenerationError([
      `La copia de la operación ${journal.operationId} está incompleta: faltan ${missingBackups.join(", ")}.`,
    ]);
  }
  for (const entry of [...journal.entries].reverse()) {
    const target = join(root, entry.path);
    if (entry.existed) {
      mkdirSync(dirname(target), { recursive: true });
      cpSync(join(root, journal.backup, entry.path), target);
    } else {
      rmSync(target, { force: true });
    }
  }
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
  const readState = options.readMigrationState ?? readDatabaseMigrationState;
  const initialDatabase = readState(root);
  const pending = pendingMigrations(root, plan, initialDatabase);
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

  // Un journal previo se atiende antes que cualquier otra decisión: nunca se continúa a ciegas
  // sobre una actualización que no alcanzó un estado terminal.
  const previous = readUpgradeJournal(root);
  if (previous) {
    if (previous.phase === "completed") {
      removeUpgradeJournal(root);
    } else {
      return {
        ...base,
        applied: [],
        deleted: [],
        conflicts: [],
        pendingMigrations: pending,
        outcome: "pending-recovery",
        message:
          `Hay una actualización interrumpida en la fase "${previous.phase}" ` +
          `(operación ${previous.operationId}). No se escribe nada.\n` +
          "Ejecuta `saint333 upgrade --recover-files` para los fallos anteriores a la base; " +
          "si la base ya migró o falló, revisa el journal, verifica/restaura la base y elimina " +
          `${JOURNAL_FILE} solo cuando el estado sea seguro.`,
      };
    }
  }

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

  // F5: una migración destructiva exige copia verificable o autorización explícita. Se comprueba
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
      const verification = options.verifyBackup;
      const validation = verification
        ? verification(backupPath)
        : verifyBackupByRestore(backupPath, {
            ...(options.databaseUrl ?? process.env["DATABASE_URL"]
              ? { databaseUrl: options.databaseUrl ?? process.env["DATABASE_URL"] }
              : {}),
            ...(options.expectedBackupMigrations
              ? { expectedMigrations: options.expectedBackupMigrations }
              : {}),
          });
      if (!validation.ok) {
        return {
          ...base,
          applied: [],
          deleted: [],
          conflicts: [],
          pendingMigrations: [],
          outcome: "destructive-blocked",
          message: `La copia de seguridad indicada no es válida: ${validation.detail}. No se escribió nada.`,
        };
      }
      if (!validation.restoreVerified && options.allowDestructive !== true) {
        return {
          ...base,
          applied: [],
          deleted: [],
          conflicts: [],
          pendingMigrations: [],
          outcome: "destructive-blocked",
          message:
            `La copia es legible (${validation.format}), pero no se verificó una restauración: ` +
            `${validation.detail}. Restaura en una base temporal o pasa --allow-destructive si ` +
            "asumes el riesgo. No se escribió nada.",
        };
      }
      authorized = true;
      const evidence = "evidence" in validation ? (validation as RestoreVerification).evidence : null;
      warnings.push(
        `Copia de seguridad validada (${validation.format}): ${options.backup}. ${validation.detail}`,
      );
      if (evidence) {
        warnings.push(
          `Restauración de prueba: backend ${evidence.backend}, base temporal ${evidence.database}, ` +
            `${String(evidence.tables)} tablas y ${String(evidence.migrations)} migraciones. ` +
            (evidence.cleanedUp
              ? "La base temporal se eliminó."
              : `AVISO: no se pudo eliminar la base temporal (${evidence.cleanupError ?? "error desconocido"}).`),
        );
      }
      if (!validation.restoreVerified) {
        warnings.push(
          "La copia es legible, pero no se ejecutó una restauración real; se autorizó explícitamente con --allow-destructive.",
        );
      }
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
          `Las migraciones pendientes contienen operaciones que requieren revisión:\n${detail}\n` +
          'Crea una copia con `pg_dump "$DATABASE_URL" -Fc -f copia.dump` y repite con `--backup=copia.dump`, ' +
          "o pasa `--allow-destructive` si asumes el riesgo. No se escribió nada.",
      };
    }
    warnings.push(`Migraciones destructivas autorizadas o de datos revisadas:\n${detail}`);
  }

  let projectLock;
  try {
    projectLock = acquireProjectLock(root);
  } catch (error) {
    if (error instanceof ProjectLockError) {
      return {
        ...base,
        applied: [],
        deleted: [],
        conflicts: [],
        pendingMigrations: pending,
        outcome: "locked",
        message: error.message,
      };
    }
    throw error;
  }

  try {
    // Se vuelve a comprobar el journal con el lock adquirido: otro proceso pudo dejarlo entre la
    // primera lectura y la adquisición.
    const racedJournal = readUpgradeJournal(root);
    if (racedJournal) {
      if (racedJournal.phase === "completed") {
        removeUpgradeJournal(root);
      } else {
        return {
          ...base,
          applied: [],
          deleted: [],
          conflicts: [],
          pendingMigrations: pending,
          outcome: "pending-recovery",
          message: `Hay una actualización interrumpida (${racedJournal.phase}) y no se continúa.`,
        };
      }
    }

    const backupRelative = `${BACKUP_DIR}/${stamp()}`;
    const backupAbsolute = join(root, backupRelative);
    const entries: JournalEntry[] = [];
    for (const path of [...applied, ...deleted, ...conflicts.map((path) => `${path}${NEW_SUFFIX}`)]) {
      if (entries.some((entry) => entry.path === path)) {
        continue;
      }
      const absolute = join(root, path);
      const existed = existsSync(absolute);
      if (existed) {
        const destination = join(backupAbsolute, path);
        mkdirSync(dirname(destination), { recursive: true });
        cpSync(absolute, destination);
      }
      entries.push({ path, existed });
    }
    const backupDir = entries.some((entry) => entry.existed) ? backupAbsolute : null;

    const operationId = projectLock.info.operationId;
    let journal: UpgradeJournal = {
      schemaVersion: 2,
      operationId,
      fromVersion,
      toVersion,
      phase: "prepared",
      backup: backupRelative,
      entries,
      pendingMigrations: pending,
      error: null,
      updatedAt: new Date().toISOString(),
    };
    writeUpgradeJournal(root, journal);
    if (projectLock.removedStale) {
      warnings.push("Se retiró un lock de actualización obsoleto de este mismo host.");
    }

    const write = options.write ?? writeAtomic;
    try {
      for (const path of applied) {
        write(root, path, plan.latest.get(path) ?? "");
      }
      for (const path of deleted) {
        rmSync(join(root, path), { force: true });
      }
      for (const path of conflicts) {
        const next = plan.latest.get(path);
        if (next !== undefined) {
          write(root, `${path}${NEW_SUFFIX}`, next);
        }
      }
      journal = journalWith(journal, "files-applied");
      writeUpgradeJournal(root, journal);
    } catch (error) {
      // Fallo antes de migrar: se restaura el árbol y se elimina el journal. Es seguro porque no
      // se ha tocado la base de datos.
      try {
        restoreJournalEntries(root, journal);
        removeUpgradeJournal(root);
      } catch (restoreError) {
        return {
          ...base,
          outcome: "post-step-failed",
          backupDir,
          warnings,
          message:
            `Fallo al escribir (${error instanceof Error ? error.message : "error desconocido"}) y ` +
            `tampoco se pudo restaurar automáticamente (${restoreError instanceof Error ? restoreError.message : "error desconocido"}). ` +
            `La copia y el journal se conservan en ${backupRelative}.`,
        };
      }
      return {
        ...base,
        outcome: "rolled-back",
        backupDir,
        message: `Fallo al escribir (${error instanceof Error ? error.message : "error desconocido"}). Se restauró el árbol desde la copia.`,
      };
    }

    let migrated = false;
    let databaseAfter = initialDatabase;
    if (pending.length > 0 && options.migrate === true) {
      try {
        (options.runMigrations ?? runDeploy)(root);
        migrated = true;
      } catch (error) {
        journal = journalWith(journal, "migration-failed", errorMessage(error));
        writeUpgradeJournal(root, journal);
        return {
          ...base,
          outcome: "migration-failed",
          migrated: false,
          backupDir,
          warnings,
          message:
            `La migración falló (${errorMessage(error)}). ` +
            "Los archivos de código están aplicados, pero el lock y los metadatos NO se actualizaron. " +
            "No hay rollback automático de la base: revisa `_prisma_migrations`, restaura desde la copia " +
            `si es necesario y conserva ${JOURNAL_FILE} hasta resolverlo. Copia de archivos: ${backupRelative}.`,
        };
      }

      // Prisma puede registrar una migración y dejar el esquema desalineado. Se comprueba antes de
      // declarar el éxito (F1/F5).
      try {
        (options.runSchemaCheck ?? runSchemaCheck)(root);
      } catch (error) {
        journal = journalWith(journal, "migration-failed", errorMessage(error));
        writeUpgradeJournal(root, journal);
        return {
          ...base,
          outcome: "migration-failed",
          migrated: true,
          backupDir,
          warnings,
          message:
            `La base de datos no coincide con el esquema después de migrar (${errorMessage(error)}). ` +
            "No se declara la actualización como correcta ni se actualiza el lock. Revisa las migraciones " +
            `y conserva ${JOURNAL_FILE} hasta verificar o restaurar la base. Copia de archivos: ${backupRelative}.`,
        };
      }

      databaseAfter = readState(root);
      if (!databaseAfter.known) {
        warnings.push(
          `No se pudo confirmar el estado de la base después de migrar: ${databaseAfter.error ?? "estado desconocido"}.`,
        );
      }
      journal = journalWith(journal, "database-migrated");
      writeUpgradeJournal(root, journal);
    }

    // F2: el cliente Prisma se regenera solo cuando el esquema o las migraciones cambiaron. Sin
    // dependencias instaladas se avisa: `pnpm install` ejecuta `prisma generate` por postinstall.
    const finalFiles = listProjectFiles(root)
      .filter((path) => !isMetadataPath(path))
      .map((path) => ({ path, content: readText(join(root, path)) }));
    const schemaContent =
      finalFiles.find((file) => file.path === "apps/api/prisma/schema.prisma")?.content ?? "";
    const schemaChanged = sha256(schemaContent) !== plan.lock.database.schemaHash;
    const needsGenerate = pending.length > 0 || schemaChanged;
    const hasDependencies = existsSync(join(root, "node_modules"));
    if (needsGenerate && hasDependencies) {
      try {
        (options.runGenerate ?? runGenerate)(root);
        warnings.push("Cliente Prisma regenerado.");
      } catch (error) {
        journal = journalWith(journal, "post-step-failed", errorMessage(error));
        writeUpgradeJournal(root, journal);
        return {
          ...base,
          outcome: "post-step-failed",
          migrated,
          backupDir,
          warnings,
          message:
            `El cliente Prisma no se pudo regenerar (${errorMessage(error)}). ` +
            'Los archivos están aplicados. Ejecuta "pnpm db:generate" antes de compilar y conserva ' +
            `${JOURNAL_FILE} hasta completar la actualización.`,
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
        journal = journalWith(journal, "post-step-failed", errorMessage(error));
        writeUpgradeJournal(root, journal);
        return {
          ...base,
          outcome: "post-step-failed",
          migrated,
          backupDir,
          warnings,
          message:
            `Los permisos nuevos no se sincronizaron (${errorMessage(error)}). ` +
            'Los archivos y el esquema están aplicados. Ejecuta "pnpm db:sync-permissions" y conserva ' +
            `${JOURNAL_FILE} hasta completar la actualización.`,
        };
      }
    }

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

    journal = journalWith(journal, "metadata-applied");
    writeUpgradeJournal(root, journal);

    const built = buildLock({
      generatedAt: new Date().toISOString(),
      template: plan.targetLock.template,
      tenancyMode: plan.targetLock.tenancyMode,
      modules: Object.entries(plan.targetLock.modules).map(([id, module]) => ({
        id,
        version: module.version,
      })),
      packages: plan.targetLock.packages,
      migrations: lockMigrationList(plan, databaseAfter, migrated, pending),
      schemaContent,
      files: [...lockFiles].map(([path, content]) => ({ path, content })),
    });
    built.lock.platform.version = toVersion;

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
    write(root, LOCK_FILE, serializeLock(built.lock));

    appendFileSync(
      join(root, HISTORY_FILE),
      `${new Date().toISOString()} ${fromVersion} -> ${toVersion} aplicados=${String(applied.length)} eliminados=${String(deleted.length)} conflictos=${String(conflicts.length)} migraciones=${String(pending.length)} migrado=${String(migrated)}\n`,
    );

    journal = journalWith(journal, "completed");
    writeUpgradeJournal(root, journal);
    removeUpgradeJournal(root);

    return {
      ...base,
      outcome: conflicts.length > 0 ? "conflicts" : "applied",
      migrated,
      backupDir,
      warnings,
      message:
        pending.length > 0 && !migrated
          ? `Hay ${String(pending.length)} migración(es) pendientes: revisa el plan y repite con --migrate.`
          : !databaseAfter.known
            ? `No se pudo verificar el estado real de la base (${databaseAfter.error ?? "estado desconocido"}). El lock conserva solo las migraciones confirmadas; repite el upgrade cuando la base esté disponible.`
            : null,
    };
  } finally {
    projectLock.release();
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "error desconocido";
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

export type RecoveryStatus = "none" | "files-restored" | "completed" | "manual-required";

export interface RecoveryResult {
  readonly status: RecoveryStatus;
  readonly journal: UpgradeJournal | null;
  readonly message: string;
}

/**
 * Recuperación controlada de una actualización interrumpida. Solo restaura archivos si la base
 * todavía no estaba migrada (fases `prepared`/`files-applied`). Si la base pudo avanzar, no se
 * revierte código automáticamente: se conserva el journal y se pide verificación manual.
 */
export function recoverInterruptedUpgrade(root: string): RecoveryResult {
  const journal = readUpgradeJournal(root);
  if (!journal) {
    return { status: "none", journal: null, message: "No hay ninguna actualización interrumpida." };
  }
  if (journal.phase === "completed") {
    removeUpgradeJournal(root);
    return {
      status: "completed",
      journal,
      message: "La actualización había terminado; solo se retiró el journal.",
    };
  }
  if (journal.phase !== "prepared" && journal.phase !== "files-applied") {
    return {
      status: "manual-required",
      journal,
      message:
        `La operación se interrumpió en la fase "${journal.phase}": la base pudo avanzar. ` +
        "No se revierten archivos automáticamente. Verifica `_prisma_migrations` y el esquema; " +
        "si hace falta, restaura la base desde una copia, y elimina el journal solo cuando el estado sea seguro.",
    };
  }

  let projectLock;
  try {
    projectLock = acquireProjectLock(root);
  } catch (error) {
    return {
      status: "manual-required",
      journal,
      message: error instanceof Error ? error.message : "No se pudo adquirir el lock.",
    };
  }
  try {
    // Releer dentro del lock: el journal pudo cambiar entre la lectura y la adquisición.
    const current = readUpgradeJournal(root);
    if (!current) {
      return { status: "none", journal: null, message: "No hay ninguna actualización interrumpida." };
    }
    if (current.phase !== "prepared" && current.phase !== "files-applied") {
      return {
        status: "manual-required",
        journal: current,
        message: `La operación cambió a la fase "${current.phase}": no se restauran archivos automáticamente.`,
      };
    }
    try {
      restoreJournalEntries(root, current);
      removeUpgradeJournal(root);
      return {
        status: "files-restored",
        journal: current,
        message: "Archivos restaurados desde la copia. La base de datos no se tocó.",
      };
    } catch (error) {
      return {
        status: "manual-required",
        journal: current,
        message: `No se pudo restaurar automáticamente: ${errorMessage(error)}`,
      };
    }
  } finally {
    projectLock.release();
  }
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
      lines.push("Actualización detenida: la migración no se completó.");
      break;
    case "post-step-failed":
      lines.push("Archivos aplicados, pero un paso posterior falló.");
      break;
    case "locked":
      lines.push("Actualización no iniciada: hay otro proceso trabajando en esta aplicación.");
      break;
    case "pending-recovery":
      lines.push("Actualización no iniciada: hay una actualización anterior interrumpida.");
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

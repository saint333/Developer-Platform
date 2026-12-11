import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { GenerationError } from "../generation/paths.js";
import { writeAtomic } from "./atomic.js";

/** Journal del lifecycle (AUD-002). Persistente hasta un estado terminal verificable. */
export const JOURNAL_FILE = ".platform/journal.json";
export const JOURNAL_SCHEMA_VERSION = 2;

export type JournalPhase =
  | "prepared"
  | "files-applied"
  | "database-migrated"
  | "metadata-applied"
  | "migration-failed"
  | "post-step-failed"
  | "completed";

const PHASES: ReadonlySet<string> = new Set([
  "prepared",
  "files-applied",
  "database-migrated",
  "metadata-applied",
  "migration-failed",
  "post-step-failed",
  "completed",
]);

export interface JournalEntry {
  readonly path: string;
  readonly existed: boolean;
}

export interface UpgradeJournal {
  readonly schemaVersion: 2;
  readonly operationId: string;
  readonly fromVersion: string;
  readonly toVersion: string;
  readonly phase: JournalPhase;
  readonly backup: string;
  readonly entries: readonly JournalEntry[];
  readonly pendingMigrations: readonly string[];
  readonly error: string | null;
  readonly updatedAt: string;
}

export function journalPath(root: string): string {
  return join(root, JOURNAL_FILE);
}

export function readUpgradeJournal(root: string): UpgradeJournal | null {
  const path = journalPath(root);
  if (!existsSync(path)) {
    return null;
  }
  let value: unknown;
  try {
    value = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new GenerationError([
      `${JOURNAL_FILE} no es JSON válido: ${error instanceof Error ? error.message : "error desconocido"}. ` +
        "No se inicia otra actualización hasta resolverlo.",
    ]);
  }
  if (!isJournal(value)) {
    throw new GenerationError([
      `${JOURNAL_FILE} no tiene el formato esperado. No se inicia otra actualización hasta resolverlo.`,
    ]);
  }
  return value;
}

function isJournal(value: unknown): value is UpgradeJournal {
  if (!value || typeof value !== "object") {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    record["schemaVersion"] === JOURNAL_SCHEMA_VERSION &&
    typeof record["operationId"] === "string" &&
    typeof record["fromVersion"] === "string" &&
    typeof record["toVersion"] === "string" &&
    typeof record["phase"] === "string" &&
    PHASES.has(record["phase"]) &&
    typeof record["backup"] === "string" &&
    Array.isArray(record["entries"]) &&
    record["entries"].every(
      (entry) =>
        entry !== null &&
        typeof entry === "object" &&
        typeof (entry as Record<string, unknown>)["path"] === "string" &&
        typeof (entry as Record<string, unknown>)["existed"] === "boolean",
    ) &&
    Array.isArray(record["pendingMigrations"]) &&
    record["pendingMigrations"].every((name) => typeof name === "string") &&
    (record["error"] === null || typeof record["error"] === "string") &&
    typeof record["updatedAt"] === "string"
  );
}

export function writeUpgradeJournal(root: string, journal: UpgradeJournal): void {
  writeAtomic(root, JOURNAL_FILE, `${JSON.stringify(journal, null, 2)}\n`);
}

export function removeUpgradeJournal(root: string): void {
  rmSync(journalPath(root), { force: true });
}

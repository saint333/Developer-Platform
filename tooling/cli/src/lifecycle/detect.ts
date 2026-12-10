import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import {
  CATALOG,
  COMPOSITION_GROUPS,
  PRESETS,
  validatePlatformConfig,
} from "@saint333/module-catalog";
import { GenerationError } from "../generation/paths.js";
import { sha256 } from "./hash.js";
import { LOCK_FILE, isDerivedPath, parsePlatformLock, type PlatformLock } from "./lock.js";

/**
 * Detección y lectura del estado de una aplicación generada (ADR 033).
 *
 * Todo es de solo lectura: localiza la aplicación, valida sus metadatos y compara el contenido
 * actual con los hashes del lock para saber qué tocó el desarrollador.
 */

export const APP_CONFIG_FILE = "platform.config.json";

/** Directorios que nunca forman parte del proyecto generado. */
const IGNORED_DIRS: ReadonlySet<string> = new Set([
  "node_modules",
  ".git",
  ".next",
  "dist",
  "build",
  "coverage",
  "storage",
  ".platform",
]);

const IGNORED_FILES: ReadonlySet<string> = new Set(["pnpm-lock.yaml", ".DS_Store", "Thumbs.db"]);

export interface AppConfig {
  readonly name: string;
  readonly template: string;
  /** Módulos resueltos (los presets ya expandidos). */
  readonly modules: readonly string[];
  readonly tenancyMode: "single" | "multi";
}

export interface AppState {
  readonly root: string;
  readonly config: AppConfig | null;
  readonly configIssues: readonly string[];
  readonly lock: PlatformLock | null;
  readonly lockIssues: readonly string[];
  /** Archivos registrados en el lock cuyo contenido cambió. */
  readonly modified: readonly string[];
  /** Archivos registrados en el lock que ya no existen. */
  readonly missing: readonly string[];
  /** Archivos del proyecto que el lock no registra (creados por el desarrollador). */
  readonly untracked: readonly string[];
  /** Migraciones presentes en el proyecto que el lock no declara. */
  readonly pendingMigrations: readonly string[];
}

/** Sube desde `start` hasta encontrar `platform.config.json`. */
export function findAppRoot(start: string): string | null {
  let current = resolve(start);
  for (let depth = 0; depth < 12; depth += 1) {
    if (existsSync(join(current, APP_CONFIG_FILE))) {
      return current;
    }
    const parent = dirname(current);
    if (parent === current) {
      break;
    }
    current = parent;
  }
  return null;
}

/** Archivos del proyecto, sin dependencias, artefactos ni secretos locales. */
export function listProjectFiles(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string, prefix: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const relative = prefix.length > 0 ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name) && !isDerivedPath(relative)) {
          walk(join(dir, entry.name), relative);
        }
        continue;
      }
      if (!entry.isFile() || IGNORED_FILES.has(entry.name) || isDerivedPath(relative)) {
        continue;
      }
      // `.env` y sus variantes locales no se versionan; `.env.example` sí forma parte del proyecto.
      if (entry.name.startsWith(".env") && entry.name !== ".env.example") {
        continue;
      }
      out.push(relative);
    }
  };
  walk(root, "");
  return out.sort();
}

function readConfig(root: string): { config: AppConfig | null; issues: string[] } {
  const path = join(root, APP_CONFIG_FILE);
  if (!existsSync(path)) {
    return { config: null, issues: [`No se encuentra ${APP_CONFIG_FILE} en ${root}.`] };
  }
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    return {
      config: null,
      issues: [
        `${APP_CONFIG_FILE} no es JSON válido: ${error instanceof Error ? error.message : "error desconocido"}`,
      ],
    };
  }
  const validation = validatePlatformConfig(json, CATALOG, PRESETS, COMPOSITION_GROUPS);
  if (!validation.ok || !validation.plan) {
    return { config: null, issues: [...validation.issues] };
  }
  const parsed = json as { name?: unknown; template?: unknown; tenancyMode?: unknown };
  return {
    config: {
      name: typeof parsed.name === "string" ? parsed.name : "",
      template: typeof parsed.template === "string" ? parsed.template : "app",
      modules: validation.plan.resolved,
      tenancyMode: parsed.tenancyMode === "single" ? "single" : "multi",
    },
    issues: [],
  };
}

function readLock(root: string): { lock: PlatformLock | null; issues: string[] } {
  const path = join(root, LOCK_FILE);
  if (!existsSync(path)) {
    return { lock: null, issues: [] };
  }
  try {
    return { lock: parsePlatformLock(readFileSync(path, "utf8")), issues: [] };
  } catch (error) {
    return {
      lock: null,
      issues: error instanceof GenerationError ? [...error.issues] : [String(error)],
    };
  }
}

function pendingMigrations(root: string, lock: PlatformLock | null): string[] {
  if (!lock) {
    return [];
  }
  const dir = join(root, "apps/api/prisma/migrations");
  if (!existsSync(dir)) {
    return [];
  }
  const applied = new Set(lock.database.migrations);
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !applied.has(entry.name))
    .map((entry) => entry.name)
    .sort();
}

/** Lee el estado completo de la aplicación sin modificar nada. */
export function readApp(root: string): AppState {
  const { config, issues: configIssues } = readConfig(root);
  const { lock, issues: lockIssues } = readLock(root);

  const modified: string[] = [];
  const missing: string[] = [];
  const untracked: string[] = [];
  if (lock) {
    for (const [path, entry] of Object.entries(lock.files)) {
      const absolute = join(root, path);
      if (!existsSync(absolute)) {
        missing.push(path);
        continue;
      }
      if (sha256(readFileSync(absolute, "utf8")) !== entry.sha256) {
        modified.push(path);
      }
    }
    const known = new Set(Object.keys(lock.files));
    for (const path of listProjectFiles(root)) {
      if (path !== LOCK_FILE && !known.has(path)) {
        untracked.push(path);
      }
    }
  }

  return {
    root,
    config,
    configIssues,
    lock,
    lockIssues,
    modified: modified.sort(),
    missing: missing.sort(),
    untracked: untracked.sort(),
    pendingMigrations: pendingMigrations(root, lock),
  };
}

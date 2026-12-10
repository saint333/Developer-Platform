import { existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { planProjectTree } from "../generate.js";
import { GenerationError, findRepoRoot } from "../generation/paths.js";
import { listProjectFiles, readApp, type AppConfig } from "./detect.js";
import { BASELINE_DIR, LOCK_FILE, isMetadataPath, parsePlatformLock, type PlatformLock } from "./lock.js";
import { classifyMerge, classifyWithoutBase, type MergeKind } from "./merge.js";
import { materializeTarget } from "./target.js";

/**
 * Plan de tres vías entre la aplicación y una versión de la plataforma (Fase 6, ADR 035).
 *
 * El árbol "theirs" se compone en memoria con el mismo generador, así que el plan siempre refleja
 * lo que produciría una generación limpia de esa versión. Los metadatos (`platform.lock.json` y
 * `.platform/`) no se comparan: los reescribe la propia actualización.
 */

export interface DiffEntry {
  readonly path: string;
  readonly kind: Exclude<MergeKind, "unchanged">;
}

export interface CollectedPlan {
  readonly targetVersion: string;
  readonly entries: readonly DiffEntry[];
  /** Contenido del destino por ruta; solo rutas del proyecto, sin metadatos. */
  readonly latest: ReadonlyMap<string, string>;
  readonly config: AppConfig;
  readonly lock: PlatformLock;
  /** Lock que produciría la generación del destino: versiones, módulos y migraciones. */
  readonly targetLock: PlatformLock;
}

export interface DiffOptions {
  /** Versión `X.Y.Z`; por defecto, la etiqueta `platform-v*` más reciente. */
  readonly version?: string;
  /** Raíz del repositorio de la plataforma; por defecto se detecta desde el CLI. */
  readonly repoRoot?: string;
  /** Módulos que se añaden a la composición antes de comparar (T6.16). */
  readonly extraModules?: readonly string[];
}

/** Compara contenido y no fin de línea: un checkout con CRLF no es un cambio del desarrollador. */
function lf(value: string | null): string | null {
  return value === null ? null : value.replace(/\r\n/g, "\n");
}

function readBlob(root: string, sha: string): string | null {
  const path = join(root, BASELINE_DIR, sha);
  return existsSync(path) ? lf(readFileSync(path, "utf8")) : null;
}

export function platformRepoRoot(): string {
  return findRepoRoot(dirname(fileURLToPath(import.meta.url)));
}

export function collectPlan(appRoot: string, options: DiffOptions = {}): CollectedPlan {
  const state = readApp(appRoot);
  if (!state.config) {
    throw new GenerationError(state.configIssues);
  }
  if (!state.lock) {
    throw new GenerationError([
      "Sin platform.lock.json no hay línea base: la aplicación no se puede comparar ni actualizar.",
    ]);
  }

  const modules = [...state.config.modules];
  for (const extra of options.extraModules ?? []) {
    if (!modules.includes(extra)) {
      modules.push(extra);
    }
  }

  const target = materializeTarget({
    repoRoot: options.repoRoot ?? platformRepoRoot(),
    version: options.version,
  });

  try {
    const theirs = planProjectTree({
      // `targetDir` no se escribe: `planProjectTree` solo compone en memoria.
      targetDir: join(tmpdir(), "saint333-plan"),
      projectName: state.config.name,
      modules,
      tenancyMode: state.config.tenancyMode,
      templateName: state.config.template,
      repoRoot: target.root,
    });

    const targetLockSource = theirs.files.get(LOCK_FILE);
    if (!targetLockSource) {
      throw new GenerationError([
        `El árbol destino no contiene ${LOCK_FILE}: la versión etiquetada no se puede usar como destino.`,
      ]);
    }
    const targetLock = parsePlatformLock(targetLockSource);

    const latest = new Map<string, string>();
    for (const [path, content] of theirs.files) {
      if (!isMetadataPath(path)) {
        latest.set(path, content);
      }
    }

    const paths = new Set<string>([
      ...Object.keys(state.lock.files),
      ...latest.keys(),
      ...listProjectFiles(appRoot).filter((path) => !isMetadataPath(path)),
    ]);

    const entries: DiffEntry[] = [];
    for (const path of [...paths].sort()) {
      const localPath = join(appRoot, path);
      const ours = existsSync(localPath) ? lf(readFileSync(localPath, "utf8")) : null;
      const next = latest.get(path) ?? null;
      const recorded = state.lock.files[path];
      const base = recorded ? readBlob(appRoot, recorded.sha256) : null;
      // Sin blob no hay ancestro: solo se puede comparar el resultado.
      const kind =
        recorded && base === null ? classifyWithoutBase(ours, next) : classifyMerge(base, ours, next);
      if (kind !== "unchanged") {
        entries.push({ path, kind });
      }
    }

    return {
      targetVersion: target.version,
      entries,
      latest,
      config: state.config,
      lock: state.lock,
      targetLock,
    };
  } finally {
    target.cleanup();
  }
}

export interface DiffPlan {
  readonly targetVersion: string;
  readonly entries: readonly DiffEntry[];
  readonly conflicts: readonly string[];
}

export function buildDiffPlan(appRoot: string, options: DiffOptions = {}): DiffPlan {
  const plan = collectPlan(appRoot, options);
  return {
    targetVersion: plan.targetVersion,
    entries: plan.entries,
    conflicts: plan.entries.filter((entry) => entry.kind === "conflict").map((entry) => entry.path),
  };
}

const SECTIONS: readonly {
  readonly kind: Exclude<MergeKind, "unchanged">;
  readonly title: string;
}[] = [
  { kind: "conflict", title: "Conflictos (decide tú; no se tocan solos)" },
  { kind: "apply", title: "Añadir o actualizar" },
  { kind: "delete", title: "Eliminar" },
  { kind: "keep-local", title: "Conservar tus cambios" },
  { kind: "keep-deleted", title: "Conservar tus borrados" },
];

export function formatDiffPlan(plan: DiffPlan): string {
  const count = (kind: Exclude<MergeKind, "unchanged">): number =>
    plan.entries.filter((entry) => entry.kind === kind).length;

  const lines = [
    `Destino: plataforma ${plan.targetVersion}`,
    `Resumen: ${String(count("apply"))} a aplicar, ${String(count("delete"))} a eliminar, ` +
      `${String(count("keep-local") + count("keep-deleted"))} conservados, ` +
      `${String(plan.conflicts.length)} conflicto(s)`,
  ];

  for (const section of SECTIONS) {
    const paths = plan.entries.filter((entry) => entry.kind === section.kind).map((e) => e.path);
    if (paths.length === 0) {
      continue;
    }
    lines.push("", `${section.title}:`);
    lines.push(...paths.map((path) => `  - ${path}`));
  }

  if (plan.entries.length === 0) {
    lines.push("", "La aplicación ya está al día con esta versión.");
  }

  return `${lines.join("\n")}\n`;
}

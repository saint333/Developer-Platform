import { existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { planProjectTree } from "../generate.js";
import { GenerationError, findRepoRoot } from "../generation/paths.js";
import { listProjectFiles, readApp } from "./detect.js";
import { BASELINE_DIR, isMetadataPath } from "./lock.js";
import { classifyMerge, classifyWithoutBase, type MergeKind } from "./merge.js";
import { materializeTarget } from "./target.js";

/**
 * `saint333 diff`: plan de tres vías entre la aplicación y una versión de la plataforma, sin
 * escribir nada (Fase 6, ADR 035).
 *
 * El árbol "theirs" se compone en memoria con el mismo generador, así que el plan siempre refleja
 * lo que produciría una generación limpia de esa versión. Los metadatos (`platform.lock.json` y
 * `.platform/`) no se comparan: los reescribe la propia actualización.
 */

export interface DiffEntry {
  readonly path: string;
  readonly kind: Exclude<MergeKind, "unchanged">;
}

export interface DiffPlan {
  readonly targetVersion: string;
  readonly entries: readonly DiffEntry[];
  readonly conflicts: readonly string[];
}

export interface DiffOptions {
  /** Versión `X.Y.Z`; por defecto, la etiqueta `platform-v*` más reciente. */
  readonly version?: string;
  /** Raíz del repositorio de la plataforma; por defecto se detecta desde el CLI. */
  readonly repoRoot?: string;
}

function platformRepoRoot(): string {
  return findRepoRoot(dirname(fileURLToPath(import.meta.url)));
}

/** Compara contenido y no fin de línea: un checkout con CRLF no es un cambio del desarrollador. */
function lf(value: string | null): string | null {
  return value === null ? null : value.replace(/\r\n/g, "\n");
}

function readBlob(root: string, sha: string): string | null {
  const path = join(root, BASELINE_DIR, sha);
  return existsSync(path) ? lf(readFileSync(path, "utf8")) : null;
}

export function buildDiffPlan(appRoot: string, options: DiffOptions = {}): DiffPlan {
  const state = readApp(appRoot);
  if (!state.config) {
    throw new GenerationError(state.configIssues);
  }
  if (!state.lock) {
    throw new GenerationError([
      "Sin platform.lock.json no hay línea base: la aplicación no se puede comparar ni actualizar.",
    ]);
  }

  const target = materializeTarget({
    repoRoot: options.repoRoot ?? platformRepoRoot(),
    version: options.version,
  });

  try {
    const theirs = planProjectTree({
      // `targetDir` no se escribe: `planProjectTree` solo compone en memoria.
      targetDir: join(tmpdir(), "saint333-diff-plan"),
      projectName: state.config.name,
      modules: state.config.modules,
      tenancyMode: state.config.tenancyMode,
      templateName: state.config.template,
      repoRoot: target.root,
    });

    const paths = new Set<string>([
      ...Object.keys(state.lock.files),
      ...theirs.files.keys(),
      ...listProjectFiles(appRoot),
    ]);

    const entries: DiffEntry[] = [];
    for (const path of [...paths].sort()) {
      if (isMetadataPath(path)) {
        continue;
      }
      const localPath = join(appRoot, path);
      const ours = existsSync(localPath) ? lf(readFileSync(localPath, "utf8")) : null;
      const latest = lf(theirs.files.get(path) ?? null);
      const recorded = state.lock.files[path];
      const base = recorded ? readBlob(appRoot, recorded.sha256) : null;
      // Sin blob no hay ancestro: solo se puede comparar el resultado.
      const kind =
        recorded && base === null
          ? classifyWithoutBase(ours, latest)
          : classifyMerge(base, ours, latest);
      if (kind !== "unchanged") {
        entries.push({ path, kind });
      }
    }

    return {
      targetVersion: target.version,
      entries,
      conflicts: entries.filter((entry) => entry.kind === "conflict").map((entry) => entry.path),
    };
  } finally {
    target.cleanup();
  }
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

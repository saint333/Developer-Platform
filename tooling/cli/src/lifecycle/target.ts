import { execFileSync, execSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GenerationError } from "../generation/paths.js";
import { parseSemver } from "./semver.js";
import { PLATFORM_VERSION } from "./version.js";

/**
 * Versión destino de `saint333 diff`: el árbol de la plataforma tal como estaba en una etiqueta
 * `platform-v<X.Y.Z>` (ADR 033), extraído a un directorio temporal.
 *
 * Sin etiqueta no hay destino: es un error, no un aviso, porque comparar contra algo distinto de
 * una versión publicada daría un plan que nadie puede reproducir.
 */

export const TARGET_TAG_PREFIX = "platform-v";
const VERSION = /^\d+\.\d+\.\d+$/;

function git(repoRoot: string, args: string): string {
  return execSync(`git ${args}`, {
    cwd: repoRoot,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

/** Etiquetas de plataforma ordenadas de menor a mayor. */
export function listTargetTags(repoRoot: string): string[] {
  const output = git(repoRoot, `tag --list "${TARGET_TAG_PREFIX}*"`);
  return output
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .filter((tag) => VERSION.test(tag.slice(TARGET_TAG_PREFIX.length)))
    .sort((left, right) => {
      const a = parseSemver(left.slice(TARGET_TAG_PREFIX.length));
      const b = parseSemver(right.slice(TARGET_TAG_PREFIX.length));
      if (!a || !b) {
        return left.localeCompare(right);
      }
      return a.major - b.major || a.minor - b.minor || a.patch - b.patch;
    });
}

export interface TargetTree {
  readonly version: string;
  readonly tag: string;
  readonly root: string;
  /** Borra el directorio temporal. */
  readonly cleanup: () => void;
}

export interface TargetOptions {
  readonly repoRoot: string;
  /** Versión `X.Y.Z`; por defecto, la etiqueta más reciente. */
  readonly version?: string;
}

function isGitRepository(root: string): boolean {
  try {
    execFileSync("git", ["rev-parse", "--git-dir"], {
      cwd: root,
      stdio: ["ignore", "ignore", "ignore"],
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Destino cuando el CLI está instalado desde el paquete y no hay repositorio: la copia `platform/`
 * que viaja junto a `dist` es el árbol de la versión instalada (ADR 038). No se copia ni se borra:
 * se usa en el sitio y el `cleanup` no hace nada.
 */
function bundledTarget(options: TargetOptions): TargetTree {
  const { repoRoot, version } = options;
  if (!existsSync(join(repoRoot, "apps/api/prisma/schema.prisma"))) {
    throw new GenerationError([
      `No hay repositorio con etiquetas ${TARGET_TAG_PREFIX}<X.Y.Z> en ${repoRoot} ni copia de la ` +
        "plataforma junto al paquete: no existe una versión destino con la que comparar.",
    ]);
  }
  if (version !== undefined && version !== PLATFORM_VERSION) {
    throw new GenerationError([
      `La versión ${version} no está disponible: esta instalación incluye la plataforma ` +
        `${PLATFORM_VERSION}. Actualiza el paquete para obtener otra versión.`,
    ]);
  }
  return {
    version: PLATFORM_VERSION,
    tag: `${TARGET_TAG_PREFIX}${PLATFORM_VERSION}`,
    root: repoRoot,
    cleanup: () => {
      // La copia es la del paquete instalado: no se borra.
    },
  };
}

export function materializeTarget(options: TargetOptions): TargetTree {
  const { repoRoot, version } = options;
  if (version !== undefined && !VERSION.test(version)) {
    throw new GenerationError([
      `Versión destino inválida: "${version}". Se espera X.Y.Z (por ejemplo 0.1.0).`,
    ]);
  }

  if (!isGitRepository(repoRoot)) {
    return bundledTarget({ repoRoot, version });
  }

  const tags = listTargetTags(repoRoot);
  const latest = version ? `${TARGET_TAG_PREFIX}${version}` : tags[tags.length - 1];
  if (!latest) {
    throw new GenerationError([
      `No hay ninguna etiqueta ${TARGET_TAG_PREFIX}<X.Y.Z> en ${repoRoot}: no existe una versión destino con la que comparar.`,
    ]);
  }
  if (!tags.includes(latest)) {
    throw new GenerationError([
      `La etiqueta ${latest} no existe. Disponibles: ${tags.length > 0 ? tags.join(", ") : "ninguna"}.`,
    ]);
  }
  const tag = latest;

  const root = mkdtempSync(join(tmpdir(), "saint333-target-"));
  const cleanup = (): void => {
    rmSync(root, { recursive: true, force: true });
  };
  try {
    // `git archive` del tag y extracción: el árbol es exactamente lo que se publicó, sin arrastrar
    // el directorio de trabajo ni archivos ignorados. `tag` ya está validado contra las etiquetas.
    // Sin shell: en Windows una ruta con `\` se corrompe al pasar por la línea de comandos.
    const archiveName = ".platform-archive.tar";
    const archive = join(root, archiveName);
    // `core.autocrlf` no debe alterar el árbol: se compara el contenido tal como está etiquetado,
    // que es el mismo que lee el generador desde el repositorio.
    execFileSync(
      "git",
      [
        "-c",
        "core.autocrlf=false",
        "-c",
        "core.eol=lf",
        "archive",
        "--format=tar",
        tag,
        "-o",
        archive,
      ],
      { cwd: repoRoot, stdio: ["ignore", "ignore", "pipe"] },
    );
    // Ruta relativa y `cwd`: GNU tar interpreta `C:\...` como un host remoto.
    execFileSync("tar", ["-xf", archiveName], {
      cwd: root,
      stdio: ["ignore", "ignore", "pipe"],
    });
    rmSync(archive, { force: true });
  } catch (error) {
    cleanup();
    throw new GenerationError([
      `No se pudo extraer el árbol de ${tag}: ${error instanceof Error ? error.message : "error desconocido"}`,
    ]);
  }

  return { version: tag.slice(TARGET_TAG_PREFIX.length), tag, root, cleanup };
}

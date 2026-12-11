import { existsSync, statSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

/**
 * Error de generación con todos los problemas encontrados. El CLI lo imprime tal cual y no
 * escribe nada: la generación solo se publica si no hubo ningún error.
 */
export class GenerationError extends Error {
  readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    super(issues.join("\n"));
    this.name = "GenerationError";
    this.issues = issues;
  }
}

/** Ruta relativa y normalizada (siempre con `/`) o error si intenta salir del proyecto. */
export function normalizeRelativePath(path: string): string {
  const normalized = path.replaceAll("\\", "/");
  if (normalized.length === 0) {
    throw new GenerationError([`Ruta vacía en la generación.`]);
  }
  if (isAbsolute(normalized) || /^[a-zA-Z]:/.test(normalized) || normalized.startsWith("/")) {
    throw new GenerationError([`Ruta absoluta no permitida en la generación: ${path}`]);
  }
  const segments = normalized.split("/");
  for (const segment of segments) {
    if (segment === ".." || segment === ".") {
      throw new GenerationError([`Ruta insegura (path traversal) en la generación: ${path}`]);
    }
    if (segment.includes("\0")) {
      throw new GenerationError([`Ruta con carácter nulo en la generación: ${path}`]);
    }
  }
  return segments.join("/");
}

/** Comprueba que `child` está dentro de `root` después de resolver la ruta. */
export function assertInsideRoot(root: string, child: string): string {
  const resolvedRoot = resolve(root);
  const resolved = resolve(root, child);
  const rel = relative(resolvedRoot, resolved);
  if (rel.length === 0 || rel.startsWith("..") || isAbsolute(rel)) {
    throw new GenerationError([`La ruta ${child} queda fuera del directorio del proyecto.`]);
  }
  return resolved;
}

/**
 * Raíz de las fuentes que necesita la generación. En el monorepo es el repositorio; en el paquete
 * publicado es la copia `platform/` incluida junto a `dist` (ADR 038).
 */
export function findPlatformRoot(start: string): string {
  try {
    const repo = findRepoRoot(start);
    // La copia empaquetada no debe tapar las fuentes vivas mientras se desarrolla.
    if (existsSync(join(repo, "tooling/module-catalog/src"))) {
      return repo;
    }
  } catch {
    // Instalado desde npm no hay repositorio: se busca la copia incluida en el paquete.
  }
  let current = resolve(start);
  for (let depth = 0; depth < 6; depth += 1) {
    const bundled = join(current, "platform");
    if (
      existsSync(join(bundled, "apps/api/prisma/schema.prisma")) &&
      existsSync(join(bundled, "tooling/templates"))
    ) {
      return bundled;
    }
    const parent = resolve(current, "..");
    if (parent === current) break;
    current = parent;
  }
  throw new GenerationError([
    "No se encontraron las fuentes de la plataforma (ni repositorio ni copia empaquetada). " +
      `Ejecuta el CLI desde una instalación completa. Buscado desde ${start}.`,
  ]);
}

/** Directorio raíz del repositorio, localizado desde el CLI compilado o desde las pruebas. */
export function findRepoRoot(start: string): string {
  let current = resolve(start);
  for (let depth = 0; depth < 8; depth += 1) {
    const hasApi = existsSync(join(current, "apps/api/src/app.module.ts"));
    const hasTemplates = existsSync(join(current, "tooling/templates"));
    if (hasApi && hasTemplates) {
      return current;
    }
    const parent = resolve(current, "..");
    if (parent === current) {
      break;
    }
    current = parent;
  }
  throw new GenerationError([
    "No se encontró la raíz del repositorio (apps/api + tooling/templates) desde " + start,
  ]);
}

/** Error claro si una ruta declarada no existe o no es un archivo. */
export function assertSourceFile(repoRoot: string, file: string): string {
  const absolute = assertInsideRoot(repoRoot, normalizeRelativePath(file));
  if (!existsSync(absolute) || !statSync(absolute).isFile()) {
    throw new GenerationError([`Archivo declarado inexistente: ${file}`]);
  }
  return absolute;
}

/** Separa una ruta relativa en segmentos, para mensajes y agrupaciones. */
export function pathSegments(path: string): string[] {
  return path.split(sep).join("/").split("/");
}

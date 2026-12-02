import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

/** Versiones publicadas en GitHub Packages (ADR 005 y ADR 016). Se fijan, nunca rangos. */
export const PUBLISHED_VERSIONS: Readonly<Record<string, string>> = {
  "@saint333/ui": "0.1.0",
  "@saint333/layouts": "0.1.0",
  "@saint333/api-client": "0.2.0",
};

const PROJECT_NAME_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

/** Valida el nombre de proyecto: minúsculas, números y guiones; sin espacios ni rutas. */
export function validateProjectName(name: string): string | null {
  if (name.length === 0 || name.length > 214) {
    return "El nombre debe tener entre 1 y 214 caracteres.";
  }
  if (!PROJECT_NAME_PATTERN.test(name)) {
    return "El nombre solo puede contener minúsculas, números y guiones, y empezar por una letra o número.";
  }
  return null;
}

export interface GenerateOptions {
  readonly templateDir: string;
  readonly targetDir: string;
  readonly projectName: string;
}

/**
 * Copia la plantilla en `targetDir`, sustituye `__PROJECT_NAME__` y fija las versiones de los
 * paquetes `@saint333/*` que ya están publicadas. El destino no puede existir previamente.
 */
export function generateProject({ templateDir, targetDir, projectName }: GenerateOptions): string[] {
  const nameError = validateProjectName(projectName);
  if (nameError) {
    throw new Error(nameError);
  }
  if (existsSync(targetDir) && readdirSync(targetDir).length > 0) {
    throw new Error(`El directorio ${targetDir} ya existe y no está vacío.`);
  }
  mkdirSync(targetDir, { recursive: true });
  cpSync(templateDir, targetDir, { recursive: true });

  const written: string[] = [];
  for (const file of listFiles(targetDir)) {
    const original = readFileSync(file, "utf8");
    const replaced = original
      .replaceAll("__PROJECT_NAME__", projectName)
      .replaceAll("__VERSIONS_UI__", PUBLISHED_VERSIONS["@saint333/ui"] ?? "")
      .replaceAll("__VERSIONS_LAYOUTS__", PUBLISHED_VERSIONS["@saint333/layouts"] ?? "")
      .replaceAll("__VERSIONS_API_CLIENT__", PUBLISHED_VERSIONS["@saint333/api-client"] ?? "");
    if (replaced !== original) {
      writeFileSync(file, replaced, "utf8");
    }
    written.push(relative(targetDir, file));
  }
  return written;
}

function listFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listFiles(full));
    } else {
      out.push(full);
    }
  }
  return out;
}

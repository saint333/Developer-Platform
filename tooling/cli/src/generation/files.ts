import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, rmdirSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve, sep } from "node:path";
import { GenerationError, normalizeRelativePath } from "./paths.js";

export interface PlannedFile {
  readonly path: string;
  /** De dónde sale el contenido, para resolver colisiones y mostrarlo en la vista previa. */
  readonly origin: string;
}

interface FileEntry extends PlannedFile {
  readonly content: string;
}

/**
 * Conjunto de archivos del proyecto generado. Detecta colisiones antes de escribir nada:
 * dos orígenes con el mismo destino y contenido distinto son un error de composición.
 */
export class FileSet {
  private readonly entries = new Map<string, FileEntry>();

  add(path: string, content: string, origin: string): void {
    const safe = normalizeRelativePath(path);
    const existing = this.entries.get(safe);
    if (existing) {
      if (existing.content === content) {
        return;
      }
      throw new GenerationError([
        `Colisión de archivos en ${safe}: ${existing.origin} y ${origin} generan contenidos distintos.`,
      ]);
    }
    this.entries.set(safe, { path: safe, content, origin });
  }

  addFromRepo(repoRoot: string, path: string): void {
    const safe = normalizeRelativePath(path);
    const absolute = resolve(repoRoot, safe);
    if (!existsSync(absolute) || !statSync(absolute).isFile()) {
      throw new GenerationError([`Archivo declarado inexistente: ${path}`]);
    }
    // LF en todo el proyecto: los hashes de la línea base no deben depender del sistema.
    this.add(safe, readFileSync(absolute, "utf8").replace(/\r\n/g, "\n"), path);
  }

  has(path: string): boolean {
    return this.entries.has(normalizeRelativePath(path));
  }

  content(path: string): string | undefined {
    return this.entries.get(normalizeRelativePath(path))?.content;
  }

  list(): PlannedFile[] {
    return [...this.entries.values()]
      .map(({ path, origin }) => ({ path, origin }))
      .sort((left, right) => left.path.localeCompare(right.path));
  }

  /** Escribe el proyecto de forma atómica: todo en un directorio temporal y un rename final. */
  commit(targetDir: string): string[] {
    const target = resolve(targetDir);
    if (existsSync(target)) {
      if (!statSync(target).isDirectory()) {
        throw new GenerationError([`El destino ${target} existe y no es un directorio.`]);
      }
      if (readdirSync(target).length > 0) {
        throw new GenerationError([`El directorio ${target} ya existe y no está vacío.`]);
      }
    }
    const parent = dirname(target);
    mkdirSync(parent, { recursive: true });
    const staging = mkdtempSync(join(parent, `.${basename(target)}.tmp-`));
    let published = false;
    try {
      for (const entry of this.entries.values()) {
        const destination = resolve(staging, entry.path);
        if (!destination.startsWith(`${staging}${sep}`)) {
          throw new GenerationError([`Ruta fuera del proyecto generado: ${entry.path}`]);
        }
        mkdirSync(dirname(destination), { recursive: true });
        writeFileSync(destination, entry.content, "utf8");
      }
      if (existsSync(target)) {
        rmdirSync(target);
      }
      renameSync(staging, target);
      published = true;
    } catch (error) {
      rmSync(staging, { recursive: true, force: true });
      if (!published) {
        // Si el rename falló después de retirar el directorio vacío, se deja el mensaje con la ruta.
        throw new GenerationError([
          `No se pudo publicar el proyecto en ${target}: ${error instanceof Error ? error.message : "error desconocido"}. No queda ningún proyecto parcial.`,
        ]);
      }
      throw error;
    }
    return this.list().map((file) => file.path);
  }
}

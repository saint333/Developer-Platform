import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { dirname, join } from "node:path";

/**
 * Escribe un archivo con temporal + rename. El temporal es único para que dos procesos no
 * compartan el mismo nombre aunque trabajen en directorios distintos o en el mismo proyecto
 * (el lock exclusivo del lifecycle evita lo segundo, pero el helper no depende de ello).
 */
export function writeAtomic(root: string, path: string, content: string): void {
  const absolute = join(root, path);
  mkdirSync(dirname(absolute), { recursive: true });
  const temporary = `${absolute}.platform-tmp-${String(process.pid)}-${randomUUID()}`;
  try {
    writeFileSync(temporary, content, "utf8");
    renameSync(temporary, absolute);
  } finally {
    rmSync(temporary, { force: true });
  }
}

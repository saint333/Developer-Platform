import { spawnSync } from "node:child_process";
import { existsSync, openSync, readSync, closeSync, statSync } from "node:fs";
import { basename } from "node:path";

/**
 * Validación de la copia que autoriza una migración destructiva (AUD-005).
 *
 * No basta con que el archivo exista: se reconoce el formato de `pg_dump` y, para formatos
 * custom/tar/directorio, se pide a `pg_restore --list` el índice (TOC). Un backup SQL plano se
 * valida como texto SQL legible, pero eso **no** demuestra que se pueda restaurar: el resultado lo
 * indica en `restoreVerified`.
 */
export type BackupFormat = "custom" | "tar" | "directory" | "plain-sql" | "unknown";

export interface BackupValidation {
  readonly ok: boolean;
  readonly format: BackupFormat;
  readonly restoreVerified: boolean;
  readonly detail: string;
}

export interface BackupValidationOptions {
  /** Inyectable en pruebas: por defecto ejecuta `pg_restore --list`. */
  readonly runList?: (path: string) => { readonly ok: boolean; readonly error: string | null };
  /**
   * Sin herramientas de PostgreSQL se reconoce la cabecera del formato, pero no se afirma que el
   * índice sea legible: el resultado queda con `restoreVerified: false`.
   */
  readonly structuralOnly?: boolean;
}

function readPrefix(path: string, bytes: number): Buffer {
  const fd = openSync(path, "r");
  try {
    const buffer = Buffer.alloc(bytes);
    const read = readSync(fd, buffer, 0, bytes, 0);
    return buffer.subarray(0, read);
  } finally {
    closeSync(fd);
  }
}

function defaultRunList(path: string): { ok: boolean; error: string | null } {
  const result = spawnSync("pg_restore", ["--list", path], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.error) {
    return {
      ok: false,
      error:
        result.error.message.includes("ENOENT")
          ? "pg_restore no está instalado; no se puede verificar el índice del backup."
          : result.error.message,
    };
  }
  if (result.status !== 0) {
    return {
      ok: false,
      error: (result.stderr || result.stdout || "pg_restore --list falló").trim(),
    };
  }
  return { ok: true, error: null };
}

function looksLikePlainSql(prefix: string): boolean {
  if (prefix.includes("\u0000")) {
    return false;
  }
  return (
    /(?:^|\n)\s*(?:--|SET\b|CREATE\b|INSERT\b|COPY\b|ALTER\b|BEGIN\b|SELECT\b)/i.test(prefix) &&
    /(?:CREATE|INSERT|COPY|ALTER)\b/i.test(prefix)
  );
}

export function validateBackup(
  path: string,
  options: BackupValidationOptions = {},
): BackupValidation {
  if (!existsSync(path)) {
    return { ok: false, format: "unknown", restoreVerified: false, detail: "La copia no existe." };
  }
  const stats = statSync(path);

  if (stats.isDirectory()) {
    const toc = `${path}/toc.dat`;
    if (!existsSync(toc)) {
      return {
        ok: false,
        format: "directory",
        restoreVerified: false,
        detail: "El directorio no contiene toc.dat: no es un backup de pg_dump -Fd.",
      };
    }
    if (options.structuralOnly) {
      return {
        ok: true,
        format: "directory",
        restoreVerified: false,
        detail: "Directorio de pg_dump reconocido por toc.dat; sin herramientas no se leyó el índice.",
      };
    }
    const listed = (options.runList ?? defaultRunList)(path);
    return listed.ok
      ? {
          ok: true,
          format: "directory",
          restoreVerified: true,
          detail: "Directorio de pg_dump con índice legible por pg_restore.",
        }
      : {
          ok: false,
          format: "directory",
          restoreVerified: false,
          detail: `pg_restore no puede leer el índice: ${listed.error ?? "error desconocido"}.`,
        };
  }

  if (!stats.isFile() || stats.size === 0) {
    return {
      ok: false,
      format: "unknown",
      restoreVerified: false,
      detail: "La copia está vacía o no es un archivo regular.",
    };
  }

  const prefix = readPrefix(path, 512);
  if (prefix.subarray(0, 5).toString("latin1") === "PGDMP") {
    if (options.structuralOnly) {
      return {
        ok: true,
        format: "custom",
        restoreVerified: false,
        detail: "Cabecera PGDMP reconocida; sin herramientas no se leyó el índice del backup.",
      };
    }
    const listed = (options.runList ?? defaultRunList)(path);
    return listed.ok
      ? {
          ok: true,
          format: "custom",
          restoreVerified: true,
          detail: "Backup custom de pg_dump con índice legible por pg_restore.",
        }
      : {
          ok: false,
          format: "custom",
          restoreVerified: false,
          detail: `pg_restore no puede leer el índice: ${listed.error ?? "error desconocido"}.`,
        };
  }

  if (prefix.length >= 262 && prefix.subarray(257, 262).toString("latin1") === "ustar") {
    if (options.structuralOnly) {
      return {
        ok: true,
        format: "tar",
        restoreVerified: false,
        detail: "Cabecera tar reconocida; sin herramientas no se leyó el índice del backup.",
      };
    }
    const listed = (options.runList ?? defaultRunList)(path);
    return listed.ok
      ? {
          ok: true,
          format: "tar",
          restoreVerified: true,
          detail: "Backup tar de pg_dump con índice legible por pg_restore.",
        }
      : {
          ok: false,
          format: "tar",
          restoreVerified: false,
          detail: `pg_restore no puede leer el índice: ${listed.error ?? "error desconocido"}.`,
        };
  }

  const text = readPrefix(path, Math.min(stats.size, 64 * 1024)).toString("utf8");
  if (looksLikePlainSql(text)) {
    return {
      ok: true,
      format: "plain-sql",
      restoreVerified: false,
      detail:
        `SQL plano reconocido (${basename(path)}). El formato es legible, pero no se ejecutó una ` +
        "restauración: usa una base temporal y `psql -v ON_ERROR_STOP=1 -f` para verificarla.",
    };
  }

  return {
    ok: false,
    format: "unknown",
    restoreVerified: false,
    detail:
      "No se reconoce el formato (se esperaba custom PGDMP, tar, directorio de pg_dump o SQL plano).",
  };
}

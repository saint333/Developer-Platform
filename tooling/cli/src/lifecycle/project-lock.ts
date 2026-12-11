import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { join, resolve } from "node:path";
import { GENERATOR_VERSION } from "./version.js";

/**
 * Lock exclusivo por aplicación para `upgrade` (AUD-003). No usa dependencias externas y funciona
 * en Windows, WSL2, Linux y macOS: creación atómica con `wx` y comprobación de vida del proceso
 * propietario. Un lock de otro host nunca se elimina automáticamente.
 */
export const PROJECT_LOCK_FILE = ".platform/upgrade.lock";

export interface ProjectLockInfo {
  readonly schemaVersion: 1;
  readonly pid: number;
  readonly host: string;
  readonly createdAt: string;
  readonly root: string;
  readonly operationId: string;
  readonly generatorVersion: string;
}

export class ProjectLockError extends Error {
  constructor(
    readonly code: "locked",
    message: string,
  ) {
    super(message);
    this.name = "ProjectLockError";
  }
}

export interface AcquireProjectLockOptions {
  readonly pid?: number;
  readonly host?: string;
  readonly now?: Date;
  readonly operationId?: string;
  /** Inyectable en pruebas. */
  readonly isProcessAlive?: (pid: number) => boolean;
}

export interface AcquiredProjectLock {
  readonly info: ProjectLockInfo;
  /** `true` si se retiró un lock del mismo host cuyo proceso ya no existe. */
  readonly removedStale: boolean;
  release(): void;
}

function defaultIsProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM significa que el proceso existe pero pertenece a otro usuario.
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

function parseLock(source: string): ProjectLockInfo | null {
  try {
    const value = JSON.parse(source) as Partial<ProjectLockInfo>;
    if (
      value.schemaVersion !== 1 ||
      typeof value.pid !== "number" ||
      typeof value.host !== "string" ||
      typeof value.createdAt !== "string" ||
      typeof value.root !== "string" ||
      typeof value.operationId !== "string"
    ) {
      return null;
    }
    return {
      schemaVersion: 1,
      pid: value.pid,
      host: value.host,
      createdAt: value.createdAt,
      root: value.root,
      operationId: value.operationId,
      generatorVersion:
        typeof value.generatorVersion === "string" ? value.generatorVersion : "desconocida",
    };
  } catch {
    return null;
  }
}

function describe(info: ProjectLockInfo): string {
  return `PID ${String(info.pid)} en ${info.host}, creado ${info.createdAt} (operación ${info.operationId})`;
}

/**
 * Adquiere el lock de la aplicación. Un lock vigente de otro proceso/host impide continuar; un
 * lock del mismo host cuyo PID ya no existe se retira y se informa. Un lock corrupto se conserva
 * y se rechaza la operación: no se adivina si la actualización anterior terminó.
 */
export function acquireProjectLock(
  root: string,
  options: AcquireProjectLockOptions = {},
): AcquiredProjectLock {
  const absolute = join(root, PROJECT_LOCK_FILE);
  mkdirSync(join(root, ".platform"), { recursive: true });
  const pid = options.pid ?? process.pid;
  const host = options.host ?? hostname();
  const now = options.now ?? new Date();
  const isAlive = options.isProcessAlive ?? defaultIsProcessAlive;
  let removedStale = false;

  if (existsSync(absolute)) {
    const source = readFileSync(absolute, "utf8");
    const current = parseLock(source);
    if (!current) {
      throw new ProjectLockError(
        "locked",
        `El lock ${PROJECT_LOCK_FILE} existe pero no se puede interpretar. ` +
          "Comprueba que no haya una actualización en curso y elimínalo manualmente solo si estás seguro.",
      );
    }
    if (current.host !== host) {
      throw new ProjectLockError(
        "locked",
        `Otra máquina (${current.host}) mantiene el lock de esta aplicación: ${describe(current)}. ` +
          "No se retira automáticamente un lock de otro host.",
      );
    }
    if (current.pid === pid || isAlive(current.pid)) {
      throw new ProjectLockError(
        "locked",
        `Ya hay una actualización en curso: ${describe(current)}. Espera a que termine o revisa el proceso.`,
      );
    }
    rmSync(absolute, { force: true });
    removedStale = true;
  }

  const info: ProjectLockInfo = {
    schemaVersion: 1,
    pid,
    host,
    createdAt: now.toISOString(),
    root: resolve(root),
    operationId: options.operationId ?? randomUUID(),
    generatorVersion: GENERATOR_VERSION,
  };

  try {
    writeFileSync(absolute, `${JSON.stringify(info, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      throw new ProjectLockError(
        "locked",
        "Otro proceso creó el lock de actualización en paralelo. No se escribió nada.",
      );
    }
    throw error;
  }

  return {
    info,
    removedStale,
    release: () => {
      // Solo se retira el lock propio: si otro proceso lo reemplazó, no se toca.
      if (!existsSync(absolute)) {
        return;
      }
      const current = parseLock(readFileSync(absolute, "utf8"));
      if (current?.operationId === info.operationId) {
        rmSync(absolute, { force: true });
      }
    },
  };
}

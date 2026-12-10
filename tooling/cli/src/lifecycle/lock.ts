import { z } from "zod";
import { GenerationError } from "../generation/paths.js";
import { sha256 } from "./hash.js";
import { classifyOwner, type FileOwner } from "./ownership.js";
import { GENERATOR_PACKAGE, GENERATOR_VERSION, PLATFORM_VERSION } from "./version.js";

/**
 * Metadatos de procedencia de una aplicación generada (ADR 033).
 *
 * `platform.lock.json` es propiedad de la herramienta: registra con qué versión se generó la
 * aplicación, qué módulos y paquetes incluye, qué migraciones aplicó y el hash de cada archivo.
 * `.platform/baseline/<sha256>` conserva el contenido de esos archivos para el merge de tres vías
 * (ADR 034). Ninguno de los dos se edita a mano.
 */

export const LOCK_FILE = "platform.lock.json";
export const BASELINE_DIR = ".platform/baseline";
export const LOCK_SCHEMA_VERSION = 1;

const digestSchema = z
  .string()
  .regex(/^[a-f0-9]{64}$/, "Se esperaba un hash SHA-256 hexadecimal de 64 caracteres");

export const fileOwnerSchema = z.enum(["managed", "mergeable", "user-owned"]);

export const platformLockSchema = z.object({
  schemaVersion: z.literal(LOCK_SCHEMA_VERSION),
  generatedAt: z.iso.datetime(),
  platform: z.object({
    version: z.string().min(1),
    generator: z.string().min(1),
  }),
  template: z.string().min(1),
  tenancyMode: z.enum(["single", "multi"]),
  modules: z.record(z.string(), z.object({ version: z.string().min(1) })),
  packages: z.record(z.string(), z.string().min(1)),
  database: z.object({
    provider: z.literal("postgresql"),
    migrations: z.array(z.string().min(1)),
    schemaHash: digestSchema,
  }),
  files: z.record(z.string(), z.object({ sha256: digestSchema, owner: fileOwnerSchema })),
});

export type PlatformLock = z.infer<typeof platformLockSchema>;
export type LockedFile = PlatformLock["files"][string];

export interface LockFileInput {
  readonly path: string;
  readonly content: string;
}

export interface BuildLockInput {
  /** Marca temporal ISO-8601 de la generación. */
  readonly generatedAt: string;
  readonly template: string;
  readonly tenancyMode: "single" | "multi";
  readonly modules: readonly { readonly id: string; readonly version: string }[];
  readonly packages: Readonly<Record<string, string>>;
  readonly migrations: readonly string[];
  /** Contenido exacto del `schema.prisma` generado (no el del repositorio). */
  readonly schemaContent: string;
  readonly files: readonly LockFileInput[];
}

export interface BaselineBlob {
  /** Ruta dentro del proyecto generado: `.platform/baseline/<sha256>`. */
  readonly path: string;
  readonly content: string;
}

export interface BuiltLock {
  readonly lock: PlatformLock;
  readonly baseline: readonly BaselineBlob[];
}

/**
 * Rutas que no forman parte del proyecto gestionado: el lock, todo `.platform/` (línea base,
 * copias, historial) y las versiones que `upgrade` deja para revisar un conflicto.
 */
export function isMetadataPath(path: string): boolean {
  return path === LOCK_FILE || path.startsWith(".platform/") || path.endsWith(".platform-new");
}

/**
 * Artefactos derivados: los produce una herramienta (Prisma, Next, TypeScript, Turborepo) y no
 * son código fuente de la aplicación. Nunca entran en el lock ni en la línea base: si entraran,
 * un `prisma generate` o un build aparecerían como cambios del desarrollador y el siguiente
 * `upgrade` los trataría como archivos gestionados (F3/F4, ADR 037).
 */
const DERIVED_DIRECTORIES: readonly string[] = [
  "apps/api/src/infrastructure/prisma/generated",
  ".turbo",
];

const DERIVED_FILES: ReadonlySet<string> = new Set(["apps/web/next-env.d.ts", ".eslintcache"]);

export function isDerivedPath(path: string): boolean {
  if (DERIVED_FILES.has(path) || path.endsWith(".tsbuildinfo")) {
    return true;
  }
  return DERIVED_DIRECTORIES.some((dir) => path === dir || path.startsWith(`${dir}/`));
}

/**
 * Construye el lock y la línea base a partir del proyecto ya compuesto en memoria.
 *
 * El orden es determinista (archivos y blobs ordenados por ruta y por hash), de modo que dos
 * generaciones con la misma composición producen el mismo lock salvo `generatedAt`.
 */
export function buildLock(input: BuildLockInput): BuiltLock {
  const files: Record<string, LockedFile> = {};
  const blobs = new Map<string, string>();
  for (const file of [...input.files].sort((left, right) => left.path.localeCompare(right.path))) {
    if (isMetadataPath(file.path) || isDerivedPath(file.path)) {
      continue;
    }
    const digest = sha256(file.content);
    files[file.path] = { sha256: digest, owner: classifyOwner(file.path) };
    // Contenido idéntico → un solo blob: la línea base no duplica archivos repetidos.
    blobs.set(digest, file.content);
  }

  const modules: Record<string, { version: string }> = {};
  for (const module of input.modules) {
    modules[module.id] = { version: module.version };
  }

  const lock: PlatformLock = {
    schemaVersion: LOCK_SCHEMA_VERSION,
    generatedAt: input.generatedAt,
    platform: {
      version: PLATFORM_VERSION,
      generator: `${GENERATOR_PACKAGE}@${GENERATOR_VERSION}`,
    },
    template: input.template,
    tenancyMode: input.tenancyMode,
    modules,
    packages: { ...input.packages },
    database: {
      provider: "postgresql",
      migrations: [...input.migrations],
      schemaHash: sha256(input.schemaContent),
    },
    files,
  };

  return {
    lock,
    baseline: [...blobs.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([digest, content]) => ({ path: `${BASELINE_DIR}/${digest}`, content })),
  };
}

export function serializeLock(lock: PlatformLock): string {
  return `${JSON.stringify(lock, null, 2)}\n`;
}

/** Lee y valida un lock; lanza `GenerationError` con todos los problemas encontrados. */
export function parsePlatformLock(source: string): PlatformLock {
  let json: unknown;
  try {
    json = JSON.parse(source);
  } catch (error) {
    throw new GenerationError([
      `${LOCK_FILE} no es JSON válido: ${error instanceof Error ? error.message : "error desconocido"}`,
    ]);
  }
  const result = platformLockSchema.safeParse(json);
  if (!result.success) {
    throw new GenerationError(
      result.error.issues.map(
        (issue) => `${LOCK_FILE}: ${issue.path.join(".") || "(raíz)"} — ${issue.message}`,
      ),
    );
  }
  return result.data;
}

/** Owner de un archivo registrado en el lock, o `undefined` si no está. */
export function ownerOf(lock: PlatformLock, path: string): FileOwner | undefined {
  return lock.files[path]?.owner;
}

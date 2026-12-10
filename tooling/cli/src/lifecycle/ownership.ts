/**
 * Clasificación de ownership de los archivos generados (ADR 034).
 *
 * - `managed`: configuración e infraestructura que debe seguir a la plataforma.
 * - `mergeable`: código generado que el desarrollador puede modificar; se fusiona en tres vías.
 * - `user-owned`: documentación que pasa a ser del desarrollador; no se sobrescribe nunca.
 *
 * La clasificación es por ruta: las rutas del proyecto generado reflejan el origen de cada archivo
 * (plantilla, configuración, módulo, generado) sin necesidad de mantener una segunda lista de
 * orígenes paralela a la del generador.
 */

export type FileOwner = "managed" | "mergeable" | "user-owned";

/** Archivos que la plataforma no vuelve a tocar nunca. */
const USER_OWNED_FILES: ReadonlySet<string> = new Set(["README.md"]);

/**
 * Configuración e infraestructura que debe seguir a la plataforma. `.env.example` no está aquí:
 * es fusionable, porque cada módulo nuevo añade variables y el desarrollador no guarda secretos
 * en él (los secretos viven en `.env`, que no se versiona).
 */
const MANAGED_FILES: ReadonlySet<string> = new Set([
  ".gitignore",
  ".npmrc",
  "package.json",
  "pnpm-workspace.yaml",
  "tsconfig.base.json",
  "docker-compose.yml",
  "platform.config.json",
  "platform.lock.json",
  "apps/api/package.json",
  "apps/api/tsconfig.json",
  "apps/api/nest-cli.json",
  "apps/api/jest.config.js",
  "apps/api/jest.integration.config.js",
  "apps/api/prisma.config.ts",
  "apps/api/prisma/migrations/migration_lock.toml",
  "apps/web/package.json",
  "apps/web/tsconfig.json",
  "apps/web/next.config.ts",
  "apps/web/postcss.config.mjs",
  "apps/web/vitest.config.ts",
]);

/** Migraciones: la plataforma las añade, nunca las reescribe (ADR 035). */
const MANAGED_PATTERNS: readonly RegExp[] = [
  /^apps\/api\/prisma\/migrations\/[^/]+\/migration\.sql$/,
];

export function classifyOwner(path: string): FileOwner {
  if (USER_OWNED_FILES.has(path)) {
    return "user-owned";
  }
  if (MANAGED_FILES.has(path) || MANAGED_PATTERNS.some((pattern) => pattern.test(path))) {
    return "managed";
  }
  return "mergeable";
}

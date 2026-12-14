/**
 * Archivos de la base de plataforma que necesita cualquier aplicación generada (FASE 4).
 *
 * Los módulos declaran sus propios archivos en su manifiesto. Todo lo que no pertenece a un
 * módulo pero sí a una aplicación (arranque, infraestructura, configuración, cliente HTTP) se
 * declara aquí, una sola vez, para que el generador no mantenga una lista paralela.
 *
 * Categorías:
 * - `shared`: código compartido que se copia tal cual del repositorio.
 * - `configuration`: configuración que se copia tal cual (next.config, jest, prisma.config...).
 * - `transformed`: archivos que el generador debe adaptar (se transforman, no se copian).
 * - `template`: archivos de `tooling/templates/app` con marcadores `__...__`.
 */

/** Transformaciones que sabe aplicar el generador. Cada valor tiene una función asociada. */
export type TransformKind =
  | "nest-app-module"
  | "prisma-schema"
  | "seed"
  | "web-root-layout"
  | "api-package"
  | "web-package"
  | "prisma-service"
  | "rls-migration";

export interface BaseFile {
  /** Ruta en el repositorio y en el proyecto generado (misma ubicación). */
  readonly file: string;
  /** Módulo sin el cual el archivo no compila (por ejemplo, los guards dependen de auth). */
  readonly requires?: string;
}

export interface BaseTransform {
  readonly file: string;
  readonly kind: TransformKind;
}

/** Código compartido de la aplicación; se copia verbatim. */
export const PLATFORM_SHARED_FILES: readonly BaseFile[] = [
  { file: "apps/api/src/main.ts" },
  { file: "apps/api/src/common/decorators/api-pagination-query.decorator.ts" },
  { file: "apps/api/src/common/decorators/require-permissions.decorator.ts" },
  // Los guards y el decorador de usuario dependen del `JwtStrategy` que registra `auth`.
  { file: "apps/api/src/common/decorators/current-user.decorator.ts", requires: "auth" },
  { file: "apps/api/src/common/filters/http-exception.filter.ts" },
  { file: "apps/api/src/common/metrics/metrics.ts" },
  { file: "apps/api/src/common/metrics/metrics.spec.ts" },
  { file: "apps/api/src/common/guards/identity.guard.ts", requires: "auth" },
  { file: "apps/api/src/common/guards/jwt-auth.guard.ts", requires: "auth" },
  { file: "apps/api/src/common/guards/permissions.guard.ts", requires: "auth" },
  { file: "apps/api/src/common/guards/permissions.guard.spec.ts", requires: "auth" },
  { file: "apps/api/src/common/pipes/zod-validation.pipe.ts" },
  { file: "apps/api/src/common/pipes/zod-validation.pipe.spec.ts" },
  { file: "apps/api/src/common/utils/slug.ts" },
  // SecurityModule lo importa siempre AppModule; solo los guards dependen de auth.
  { file: "apps/api/src/common/security/password.service.ts" },
  { file: "apps/api/src/common/security/security.module.ts" },
  // Correo del flujo de recuperación de contraseña (ADR 047); auth es su único consumidor.
  { file: "apps/api/src/common/mail/mail.module.ts", requires: "auth" },
  { file: "apps/api/src/common/mail/mail.service.ts", requires: "auth" },
  { file: "apps/api/src/common/mail/resend-mail.service.ts", requires: "auth" },
  { file: "apps/api/src/config/env.ts" },
  { file: "apps/api/src/infrastructure/prisma/prisma.module.ts" },
  // RLS multiempresa (ADR 046): el contexto transaccional y el facade que exige organización.
  { file: "apps/api/src/infrastructure/prisma/tenant-context.ts" },
  { file: "apps/api/src/infrastructure/prisma/tenant-unit-of-work.ts" },
  { file: "apps/api/src/common/interceptors/tenant-context.interceptor.ts" },
  { file: "apps/api/src/infrastructure/prisma/serializable-transaction.ts" },
  { file: "apps/api/src/infrastructure/prisma/serializable-transaction.spec.ts" },
  { file: "apps/api/src/openapi/document.ts" },
  { file: "apps/api/scripts/check-db.ts" },
  // Provisión del rol de runtime y verificación de cobertura RLS (ADR 046).
  { file: "apps/api/scripts/setup-db-roles.ts" },
  { file: "apps/api/scripts/check-rls-coverage.ts" },
  { file: "apps/web/features/api/client.ts" },
  { file: "apps/web/test/setup.ts" },
];

/** Configuración que se copia verbatim: ya es independiente del monorepo. */
export const PLATFORM_CONFIGURATION_FILES: readonly string[] = [
  "apps/api/nest-cli.json",
  "apps/api/jest.config.js",
  "apps/api/jest.integration.config.js",
  "apps/api/prisma.config.ts",
  "apps/web/next.config.ts",
  "apps/web/postcss.config.mjs",
  "apps/web/vitest.config.ts",
];

/**
 * Migración de plataforma con las políticas de RLS. El generador no la copia: la reparte por
 * módulo en migraciones propias (ADR 046), pero el paquete debe incluirla para poder hacerlo.
 */
export const PLATFORM_RLS_MIGRATION = "20261213090000_rls_multi_tenant";

/** Migraciones de plataforma que el generador lee y reescribe por composición. */
export const PLATFORM_MIGRATION_FILES: readonly string[] = [
  `apps/api/prisma/migrations/${PLATFORM_RLS_MIGRATION}/migration.sql`,
];

/** Archivos del repositorio que el generador adapta antes de escribirlos. */
export const PLATFORM_TRANSFORMED_FILES: readonly BaseTransform[] = [
  { file: "apps/api/src/app.module.ts", kind: "nest-app-module" },
  // El facade de Prisma conserva solo los delegados de los modelos presentes (ADR 046).
  { file: "apps/api/src/infrastructure/prisma/prisma.service.ts", kind: "prisma-service" },
  { file: "apps/api/prisma/schema.prisma", kind: "prisma-schema" },
  { file: "apps/api/prisma/seed.ts", kind: "seed" },
  { file: "apps/web/app/layout.tsx", kind: "web-root-layout" },
  { file: "apps/api/package.json", kind: "api-package" },
  { file: "apps/web/package.json", kind: "web-package" },
  {
    file: `apps/api/prisma/migrations/${PLATFORM_RLS_MIGRATION}/migration.sql`,
    kind: "rls-migration",
  },
];

/** Configuración propia del proyecto generado; vive en `tooling/templates/app`. */
export const PLATFORM_TEMPLATE_FILES: readonly string[] = [
  ".gitignore",
  ".npmrc",
  "package.json",
  "pnpm-workspace.yaml",
  "tsconfig.base.json",
  "apps/api/tsconfig.json",
  "apps/web/tsconfig.json",
  "apps/web/app/globals.css",
];

/** Archivos que el motor construye en memoria (no salen de ninguna copia). */
export const PLATFORM_GENERATED_FILES: readonly string[] = [
  ".env.example",
  "README.md",
  "docker-compose.yml",
  "platform.config.json",
  "platform.lock.json",
  "apps/web/app/page.tsx",
  "apps/web/features/shell/app-shell.tsx",
  "apps/web/features/shell/navigation.ts",
];

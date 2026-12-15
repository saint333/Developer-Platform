import { CATALOG, type CompositionPlan, type ModuleManifest, type TenancyMode } from "@saint333/module-catalog";
import type { FileSet } from "./files.js";
import { sha256 } from "../lifecycle/hash.js";
import { LOCK_FILE, isMetadataPath, parsePlatformLock } from "../lifecycle/lock.js";

import { normalizeRelativePath } from "./paths.js";
import { parsePrismaSchema } from "./schema.js";
import type { NavigationEntry } from "./web.js";

/**
 * Validación estructural del proyecto generado. Se ejecuta en memoria, antes de escribir:
 * un proyecto con un módulo sin sus archivos, una migración incompleta o una navegación rota no
 * llega al disco.
 */

export interface GeneratedValidationInput {
  readonly files: FileSet;
  readonly plan: CompositionPlan;
  readonly manifests: readonly ModuleManifest[];
  readonly schemaModels: readonly string[];
  readonly schemaTables: readonly string[];
  /** Todas las migraciones escritas en el proyecto, incluidas las de RLS (ADR 046). */
  readonly migrations: readonly { readonly name: string }[];
  readonly navigation: readonly NavigationEntry[];
  readonly tenancyMode: TenancyMode;
  readonly selectedPermissions: readonly string[];
  readonly publishedVersions: Readonly<Record<string, string>>;
}

const REQUIRED_FILES = [
  ".gitignore",
  ".npmrc",
  ".env.example",
  "README.md",
  "docker-compose.yml",
  "docker-compose.prod.yml",
  "docker/Dockerfile.api",
  "docker/Dockerfile.web",
  ".dockerignore",
  ".github/workflows/ci.yml",
  "package.json",
  "pnpm-workspace.yaml",
  "tsconfig.base.json",
  "platform.config.json",
  "platform.lock.json",
  "apps/api/package.json",
  "apps/api/tsconfig.json",
  "apps/api/nest-cli.json",
  "apps/api/jest.config.js",
  "apps/api/prisma.config.ts",
  "apps/api/prisma/schema.prisma",
  "apps/api/prisma/seed.ts",
  "apps/api/prisma/migrations/migration_lock.toml",
  "apps/api/src/main.ts",
  "apps/api/src/app.module.ts",
  "apps/api/src/config/env.ts",
  "apps/api/src/infrastructure/prisma/prisma.module.ts",
  "apps/web/package.json",
  "apps/web/tsconfig.json",
  "apps/web/next.config.ts",
  "apps/web/postcss.config.mjs",
  "apps/web/app/globals.css",
  "apps/web/app/layout.tsx",
  "apps/web/app/page.tsx",
  "apps/web/features/api/client.ts",
];

/**
 * Archivos que la composición debe contener para este módulo. Las pruebas transversales solo
 * cuentan cuando todos sus módulos requeridos están seleccionados (misma regla que la generación).
 */
function manifestFiles(manifest: ModuleManifest, selected: ReadonlySet<string>): string[] {
  const conditional = manifest.quality.conditionalIntegrationTests
    .filter((test) => test.requiresModules.every((id) => selected.has(id)))
    .map((test) => test.file);
  return [
    ...manifest.backend.files,
    ...manifest.frontend.files,
    ...manifest.frontend.shared,
    ...manifest.frontend.routes.map((route) => route.page),
    ...manifest.quality.unitTests,
    ...manifest.quality.integrationTests,
    ...conditional,
    ...manifest.quality.e2eTests,
    ...manifest.quality.docs,
  ].map((file) => normalizeRelativePath(file));
}

export function validateGeneratedProject(input: GeneratedValidationInput): string[] {
  const issues: string[] = [];
  const { files, plan, manifests } = input;

  for (const file of REQUIRED_FILES) {
    if (!files.has(file)) {
      issues.push(`Falta el archivo obligatorio del proyecto: ${file}`);
    }
  }

  const selected = new Set(plan.resolved);
  const selectedFiles = new Set(manifests.flatMap((manifest) => manifestFiles(manifest, selected)));

  for (const manifest of manifests) {
    for (const file of manifestFiles(manifest, selected)) {
      if (!files.has(file)) {
        issues.push(`Módulo ${manifest.id}: falta el archivo declarado ${file}`);
      }
    }
  }

  for (const manifest of CATALOG) {
    if (selected.has(manifest.id)) {
      continue;
    }
    for (const file of manifestFiles(manifest, selected)) {
      if (!selectedFiles.has(file) && files.has(file)) {
        issues.push(`Se copió un archivo de un módulo no seleccionado (${manifest.id}): ${file}`);
      }
    }
    if (files.has(`apps/api/src/modules/${manifest.id}/index.ts`)) {
      issues.push(`Se copió el módulo NestJS no seleccionado: ${manifest.id}`);
    }
  }

  const appModule = files.content("apps/api/src/app.module.ts") ?? "";
  for (const manifest of manifests) {
    if (manifest.backend.nestModule && !appModule.includes(manifest.backend.nestModule)) {
      issues.push(`app.module.ts no registra ${manifest.backend.nestModule}`);
    }
  }
  for (const manifest of CATALOG) {
    if (!selected.has(manifest.id) && manifest.backend.nestModule && appModule.includes(`${manifest.backend.nestModule},`)) {
      issues.push(`app.module.ts registra un módulo no seleccionado: ${manifest.backend.nestModule}`);
    }
  }

  const schemaSource = files.content("apps/api/prisma/schema.prisma");
  if (!schemaSource) {
    issues.push("Falta el esquema Prisma generado.");
  } else {
    const parsed = parsePrismaSchema(schemaSource);
    const models = [...parsed.models.keys()].sort();
    const expected = [...input.schemaModels].sort();
    if (models.join(",") !== expected.join(",")) {
      issues.push(
        `El esquema generado tiene modelos distintos a la composición: ${models.join(", ")} (esperado: ${expected.join(", ")}).`,
      );
    }
    const tables = new Set([...parsed.models.values()].map((model) => model.table));
    for (const model of parsed.models.values()) {
      for (const field of model.fields) {
        if (parsed.models.has(field.type) && !models.includes(field.type)) {
          issues.push(`Relación rota en el esquema: ${model.name}.${field.name} → ${field.type}`);
        }
      }
      if (!tables.has(model.table)) {
        issues.push(`El esquema no mapea la tabla de ${model.name}.`);
      }
    }
    if (!parsed.header.includes("datasource db")) {
      issues.push("El esquema generado no conserva el bloque datasource.");
    }
    for (const table of input.schemaTables) {
      if (!tables.has(table)) {
        issues.push(`El esquema compuesto no incluye la tabla ${table}.`);
      }
    }
  }

  const createdTables = new Set<string>();
  for (const migration of input.migrations) {
    const path = `apps/api/prisma/migrations/${migration.name}/migration.sql`;
    const content = files.content(path);
    if (!content) {
      issues.push(`Falta la migración ${migration.name}.`);
      continue;
    }
    for (const match of content.matchAll(/CREATE TABLE "([^"]+)"/g)) {
      if (match[1]) {
        createdTables.add(match[1]);
      }
    }
  }
  for (const table of input.schemaTables) {
    if (!createdTables.has(table)) {
      issues.push(`Ninguna migración generada crea la tabla ${table}.`);
    }
  }
  if (input.migrations.length === 0) {
    issues.push("La composición no generó migraciones.");
  }

  const routePages = new Map(
    manifests.flatMap((manifest) =>
      manifest.frontend.routes.map((route) => [route.path, route.page] as const),
    ),
  );
  for (const entry of input.navigation) {
    const page = routePages.get(entry.href);
    if (!page) {
      issues.push(`La navegación apunta a una ruta sin página declarada: ${entry.href}`);
    } else if (!files.has(page)) {
      issues.push(`La navegación apunta a una página ausente: ${entry.href} (${page})`);
    }
  }
  const navigationFile = files.content("apps/web/features/shell/navigation.ts");
  if (input.navigation.length > 0) {
    if (!navigationFile) {
      issues.push("Falta el archivo de navegación generado.");
    } else {
      for (const entry of input.navigation) {
        if (!navigationFile.includes(`href: ${JSON.stringify(entry.href)}`)) {
          issues.push(`La navegación generada no incluye ${entry.href}.`);
        }
      }
    }
    if (!files.has("apps/web/features/shell/app-shell.tsx")) {
      issues.push("Falta el shell generado.");
    }
  } else if (navigationFile) {
    issues.push("Se generó navegación sin rutas en la composición.");
  }

  const seed = files.content("apps/api/prisma/seed.ts") ?? "";
  for (const code of input.selectedPermissions) {
    if (!seed.includes(`code: "${code}"`)) {
      issues.push(`El seed no incluye el permiso ${code}.`);
    }
  }
  const otherPermissions = CATALOG.filter((manifest) => !selected.has(manifest.id)).flatMap(
    (manifest) => manifest.security.permissions,
  );
  for (const code of new Set(otherPermissions)) {
    if (!input.selectedPermissions.includes(code) && seed.includes(`code: "${code}"`)) {
      issues.push(`El seed incluye el permiso de un módulo no seleccionado: ${code}.`);
    }
  }

  const env = files.content(".env.example") ?? "";
  if (!env.includes(`TENANCY_MODE=${input.tenancyMode}`)) {
    issues.push(`.env.example no fija TENANCY_MODE=${input.tenancyMode}.`);
  }
  if (selected.has("auth") && !env.includes("JWT_SECRET=")) {
    issues.push(".env.example no declara JWT_SECRET.");
  }

  const config = files.content("platform.config.json");
  if (config) {
    try {
      const parsed = JSON.parse(config) as { modules?: string[]; tenancyMode?: string };
      if ((parsed.modules ?? []).join(",") !== plan.resolved.join(",")) {
        issues.push("platform.config.json no coincide con la composición resuelta.");
      }
      if (parsed.tenancyMode !== input.tenancyMode) {
        issues.push("platform.config.json no coincide con el modo de tenancy.");
      }
    } catch {
      issues.push("platform.config.json generado no es JSON válido.");
    }
  }

  const lockSource = files.content(LOCK_FILE);
  if (!lockSource) {
    issues.push("Falta platform.lock.json (metadatos de procedencia).");
  } else {
    try {
      const lock = parsePlatformLock(lockSource);
      const lockedModules = Object.keys(lock.modules).sort();
      const expectedModules = [...plan.resolved].sort();
      if (lockedModules.join(",") !== expectedModules.join(",")) {
        issues.push("platform.lock.json no coincide con la composición resuelta.");
      }
      if (lock.tenancyMode !== input.tenancyMode) {
        issues.push("platform.lock.json no coincide con el modo de tenancy.");
      }
      const expectedFiles = files
        .list()
        .map((file) => file.path)
        .filter((path) => !isMetadataPath(path));
      for (const path of expectedFiles) {
        if (!lock.files[path]) {
          issues.push(`platform.lock.json no registra el archivo ${path}.`);
        }
      }
      for (const [path, entry] of Object.entries(lock.files)) {
        const content = files.content(path);
        if (content === undefined) {
          issues.push(`platform.lock.json declara un archivo ausente: ${path}`);
        } else if (sha256(content) !== entry.sha256) {
          issues.push(`platform.lock.json tiene un hash incorrecto para ${path}.`);
        }
      }
      const schemaContent = files.content("apps/api/prisma/schema.prisma") ?? "";
      if (sha256(schemaContent) !== lock.database.schemaHash) {
        issues.push("platform.lock.json no coincide con el esquema Prisma generado.");
      }
      const migrationNames = input.migrations.map((migration) => migration.name);
      if (lock.database.migrations.join(",") !== migrationNames.join(",")) {
        issues.push("platform.lock.json no coincide con las migraciones generadas.");
      }
    } catch (error) {
      issues.push(error instanceof Error ? error.message : "platform.lock.json inválido.");
    }
  }

  const webPackage = files.content("apps/web/package.json");
  if (webPackage) {
    for (const [name, version] of Object.entries(input.publishedVersions)) {
      if (!webPackage.includes(`"${name}": "${version}"`)) {
        issues.push(`apps/web no fija ${name}@${version} (paquete publicado).`);
      }
    }
  }
  for (const path of ["apps/web/package.json", "apps/api/package.json"]) {
    const content = files.content(path) ?? "";
    if (content.includes("workspace:") || content.includes("@saint333/config-")) {
      issues.push(`${path} conserva dependencias del monorepo.`);
    }
  }

  for (const file of files.list()) {
    if (!/\.(ts|tsx|js|mjs|json|css|md|yml|yaml|npmrc|example)$/.test(file.path)) {
      continue;
    }
    const content = files.content(file.path) ?? "";
    if (content.includes("from \"../../../../packages/") || content.includes("tooling/templates")) {
      issues.push(`${file.path} importa archivos del monorepo original.`);
    }
  }

  return [...new Set(issues)];
}

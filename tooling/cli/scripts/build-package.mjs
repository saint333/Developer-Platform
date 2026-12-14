#!/usr/bin/env node
/**
 * Prepara `create-saintstack-app` para distribuirse fuera del monorepo (ADR 038, ADR 043).
 *
 * - Empaqueta el CLI y el catálogo en `dist` con esbuild: el paquete instalado no necesita
 *   `@saint333/module-catalog` desde un registry.
 * - Copia a `platform/` exactamente las fuentes que el generador lee (plantilla, esquema,
 *   migraciones, módulos y configuración). No copia `node_modules`, `.next` ni artefactos.
 * - Falla si un manifiesto declara un archivo que no existe: el paquete nunca sale incompleto.
 */
import { build } from "esbuild";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, copyFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import {
  CATALOG,
  PLATFORM_CONFIGURATION_FILES,
  PLATFORM_MIGRATION_FILES,
  PLATFORM_SHARED_FILES,
  PLATFORM_TEMPLATE_FILES,
  PLATFORM_TRANSFORMED_FILES,
} from "@saint333/module-catalog";

const cliRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const repoRoot = dirname(dirname(cliRoot));
const platformRoot = join(cliRoot, "platform");

await build({
  entryPoints: [join(cliRoot, "src/index.ts"), join(cliRoot, "src/saintstack.ts")],
  outdir: join(cliRoot, "dist"),
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  sourcemap: true,
  logLevel: "info",
});

const files = new Set();
function add(path) {
  files.add(path.replaceAll("\\", "/"));
}

for (const file of PLATFORM_TEMPLATE_FILES) add(`tooling/templates/app/${file}`);
for (const entry of PLATFORM_SHARED_FILES) add(entry.file);
for (const file of PLATFORM_CONFIGURATION_FILES) add(file);
for (const entry of PLATFORM_TRANSFORMED_FILES) add(entry.file);
for (const file of PLATFORM_MIGRATION_FILES) add(file);
add("apps/api/prisma/migrations/migration_lock.toml");

for (const manifest of CATALOG) {
  for (const file of [
    ...manifest.backend.files,
    ...manifest.frontend.files,
    ...manifest.frontend.shared,
    ...manifest.frontend.routes.map((route) => route.page),
    ...manifest.quality.unitTests,
    ...manifest.quality.integrationTests,
    ...manifest.quality.conditionalIntegrationTests.map((test) => test.file),
    ...manifest.quality.e2eTests,
    ...manifest.quality.docs,
  ]) {
    add(file);
  }
  for (const migration of manifest.database.migrations) {
    add(`apps/api/prisma/migrations/${migration}/migration.sql`);
  }
}

const missing = [...files].filter((file) => !existsSync(join(repoRoot, file)));
if (missing.length > 0) {
  console.error(`El paquete quedaría incompleto. Faltan ${String(missing.length)} archivos:`);
  for (const file of missing) console.error(`  - ${file}`);
  process.exit(1);
}

rmSync(platformRoot, { recursive: true, force: true });
for (const file of files) {
  const destination = join(platformRoot, file);
  mkdirSync(dirname(destination), { recursive: true });
  copyFileSync(join(repoRoot, file), destination);
}

// La plantilla se copia completa. npm ignora `.gitignore` y `.npmrc` en cualquier nivel, así que
// dentro del paquete se guardan como `_gitignore` y `_npmrc`; el generador los reconoce.
const templateDir = join(repoRoot, "tooling/templates/app");
const bundledTemplate = join(platformRoot, "tooling/templates/app");
function copyTemplate(source, destination) {
  mkdirSync(destination, { recursive: true });
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    const from = join(source, entry.name);
    const name =
      entry.name === ".gitignore" ? "_gitignore" : entry.name === ".npmrc" ? "_npmrc" : entry.name;
    const to = join(destination, name);
    if (entry.isDirectory()) {
      copyTemplate(from, to);
    } else {
      copyFileSync(from, to);
    }
  }
}
copyTemplate(templateDir, bundledTemplate);

const packageJson = JSON.parse(readFileSync(join(cliRoot, "package.json"), "utf8"));
if (!packageJson.files?.includes("platform")) {
  console.error("package.json debe incluir `platform` en files para publicar las fuentes.");
  process.exit(1);
}
console.log(
  `Paquete preparado: ${String(files.size)} archivos de plataforma en ${relative(repoRoot, platformRoot)}.`,
);

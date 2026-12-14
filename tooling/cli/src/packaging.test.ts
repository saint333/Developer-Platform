import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { RLS_MIGRATION_SOURCE } from "./generation/rls.js";
import {
  CATALOG,
  PLATFORM_CONFIGURATION_FILES,
  PLATFORM_MIGRATION_FILES,
  PLATFORM_SHARED_FILES,
  PLATFORM_TEMPLATE_FILES,
  PLATFORM_TRANSFORMED_FILES,
} from "@saint333/module-catalog";

/**
 * El paquete publicado copia a `platform/` solo lo que el catálogo declara. Si el generador lee
 * una ruta del repositorio que nadie declaró, la instalación desde npm falla al generar y el
 * monorepo no lo nota: las pruebas corren contra las fuentes vivas. Esta prueba compara las dos
 * listas.
 */

const here = fileURLToPath(new URL(".", import.meta.url));
const REPO_ROOT = join(here, "../../..");

/** Las mismas rutas que copia `scripts/build-package.mjs`. */
function packagedPaths(): Set<string> {
  const paths = new Set<string>();
  for (const file of PLATFORM_TEMPLATE_FILES) paths.add(`tooling/templates/app/${file}`);
  for (const entry of PLATFORM_SHARED_FILES) paths.add(entry.file);
  for (const file of PLATFORM_CONFIGURATION_FILES) paths.add(file);
  for (const entry of PLATFORM_TRANSFORMED_FILES) paths.add(entry.file);
  for (const file of PLATFORM_MIGRATION_FILES) paths.add(file);
  paths.add("apps/api/prisma/migrations/migration_lock.toml");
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
      paths.add(file);
    }
    for (const migration of manifest.database.migrations) {
      paths.add(`apps/api/prisma/migrations/${migration}/migration.sql`);
    }
  }
  return paths;
}

/** Rutas literales que `generate.ts` lee de la plataforma. */
function readPaths(): string[] {
  const source = readFileSync(join(here, "generate.ts"), "utf8");
  const pattern = /readRepo\(repoRoot, "([^"]+)"\)/g;
  return [...source.matchAll(pattern)].flatMap((match) => match[1] ?? []);
}

/**
 * Cada import relativo dentro de un archivo empaquetado debe apuntar a otro archivo empaquetado.
 * Es la comprobación que detecta un archivo nuevo que el módulo usa y su manifiesto no declara: en
 * el monorepo compila, y solo falla en la aplicación generada.
 */
function unresolvedImports(): string[] {
  const declared = packagedPaths();
  const unresolved: string[] = [];
  for (const file of declared) {
    if (!/^apps\/(api\/src|web)\//.test(file) || !/\.tsx?$/.test(file)) continue;
    // El cliente de Prisma se genera al instalar y no viaja en el paquete.
    if (file.includes("/generated/")) continue;
    let source: string;
    try {
      source = readFileSync(join(REPO_ROOT, file), "utf8");
    } catch {
      continue; // Manifiesto con un archivo que ya no existe: lo cubre verifyManifests.
    }
    for (const match of source.matchAll(/from\s+"(\.{1,2}\/[^"]+)"/g)) {
      const target = match[1];
      if (target === undefined || /(^|\/)generated\//.test(target)) continue;
      const base = join(dirname(file), target).replaceAll("\\", "/");
      const candidates = [
        `${base}.ts`,
        `${base}.tsx`,
        `${base}/index.ts`,
        `${base}/index.tsx`,
        base,
      ];
      if (!candidates.some((candidate) => declared.has(candidate))) {
        unresolved.push(`${file} → ${target}`);
      }
    }
  }
  return unresolved;
}

describe("empaquetado del CLI", () => {
  it("no deja imports relativos sin archivo empaquetado", () => {
    expect(unresolvedImports()).toEqual([]);
  });

  it("declara en el catálogo cada archivo que el generador lee del repositorio", () => {
    const declared = packagedPaths();
    const missing = readPaths().filter((path) => !declared.has(path));
    expect(missing).toEqual([]);
  });

  it("incluye el facade de Prisma, que el generador transforma por composición", () => {
    expect(packagedPaths().has("apps/api/src/infrastructure/prisma/prisma.service.ts")).toBe(true);
  });

  it("incluye la migración de RLS que el generador reparte por módulo", () => {
    expect(packagedPaths().has(`apps/api/prisma/migrations/${RLS_MIGRATION_SOURCE}/migration.sql`)).toBe(
      true,
    );
  });
});

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  CATALOG,
  COMPOSITION_GROUPS,
  CORE_MODULE_IDS,
  IDENTITY_MODULE_IDS,
  MODULE_IDS,
  PRESETS,
  getModule,
} from "./catalog.js";
import { expandPresets, resolveComposition } from "./resolve.js";
import { verifyManifests } from "./verify.js";

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));

function missing(paths: readonly string[]): string[] {
  return paths.filter((path) => !existsSync(join(repoRoot, path)));
}

describe("catálogo real", () => {
  it("representa exactamente los módulos que existen en el backend", () => {
    const directoryModules = readdirSync(join(repoRoot, "apps/api/src/modules"), {
      withFileTypes: true,
    })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    expect([...MODULE_IDS].sort()).toEqual(directoryModules);
  });

  it("declara artefactos de backend, frontend, rutas y tests que existen", () => {
    const paths = CATALOG.flatMap((manifest) => [
      ...manifest.backend.files,
      ...manifest.frontend.files,
      ...manifest.frontend.shared,
      ...manifest.frontend.routes.map((route) => route.page),
      ...manifest.frontend.services,
      ...manifest.quality.unitTests,
      ...manifest.quality.integrationTests,
      ...manifest.quality.conditionalIntegrationTests.map((test) => test.file),
      ...manifest.quality.e2eTests,
      ...manifest.quality.docs,
    ]);
    expect(missing(paths)).toEqual([]);
  });

  it("no repite archivos dentro de un mismo módulo", () => {
    for (const manifest of CATALOG) {
      const files = [
        ...manifest.backend.files,
        ...manifest.frontend.files,
        ...manifest.frontend.shared,
        ...manifest.frontend.routes.map((route) => route.page),
      ];
      expect(files.length).toBe(new Set(files).size);
      expect(files.every((file) => !file.includes("\\"))).toBe(true);
    }
  });

  it("declara una entrada de menú con icono para cada ruta", () => {
    for (const manifest of CATALOG) {
      for (const item of manifest.frontend.navigation) {
        expect(item.icon).toMatch(/^[A-Z][A-Za-z0-9]+$/);
        expect(manifest.frontend.routes.map((route) => route.path)).toContain(item.href);
      }
    }
  });

  it("no declara rutas ni archivos de navegación duplicados entre módulos", () => {
    const routes = CATALOG.flatMap((manifest) => manifest.frontend.routes.map((route) => route.path));
    expect(routes.length).toBe(new Set(routes).size);
    const navigation = CATALOG.flatMap((manifest) => manifest.frontend.navigation.map((item) => item.href));
    expect(navigation.length).toBe(new Set(navigation).size);
  });

  it("declara migraciones que existen", () => {
    const migrations = CATALOG.flatMap((manifest) =>
      manifest.database.migrations.map((name) => `apps/api/prisma/migrations/${name}`),
    );
    expect(missing(migrations)).toEqual([]);
  });

  it("solo enlaza navegación a rutas declaradas en el catálogo", () => {
    const routes = new Set(
      CATALOG.flatMap((manifest) => manifest.frontend.routes.map((route) => route.path)),
    );
    const navigation = CATALOG.flatMap((manifest) => manifest.frontend.navigation);
    expect(navigation.filter((item) => !routes.has(item.href))).toEqual([]);
  });

  it("los módulos de negocio declaran aislamiento por organización", () => {
    const business = CATALOG.filter((manifest) => manifest.category === "business");
    expect(business.length).toBeGreaterThan(0);
    for (const manifest of business) {
      expect(manifest.security.organizationContext).toBe("required");
      expect(manifest.security.isolation).toBe("organization");
      expect(manifest.security.tenancyModes).toEqual(["single", "multi"]);
    }
  });

  it("el preset core cubre la base técnica de la aplicación", () => {
    expect(getModule("core")).toBeUndefined();
    expect(CORE_MODULE_IDS).toEqual(
      expect.arrayContaining([
        "auth",
        "users",
        "roles",
        "permissions",
        "organizations",
        "audit",
        "notifications",
        "files",
        "health",
      ]),
    );
    const expanded = expandPresets(["core"], PRESETS);
    expect(resolveComposition(CATALOG, expanded.modules).errors).toEqual([]);
    expect(PRESETS.map((preset) => preset.id)).toContain("core");
  });

  it("declara los modos single y multi en todos los manifiestos", () => {
    for (const manifest of CATALOG) {
      expect(manifest.security.tenancyModes.length).toBeGreaterThan(0);
      const allowed: readonly string[] = ["single", "multi"];
      expect(manifest.security.tenancyModes.every((mode) => allowed.includes(mode))).toBe(true);
    }
  });

  it("expone los presets y módulos necesarios para el CLI", () => {
    expect(
      getModule("inventory")?.dependencies.required.map((dependency) => dependency.id),
    ).toEqual(["audit", "products", "warehouses"]);
  });

  it("el grupo identity completa las selecciones parciales de identidad", () => {
    expect(IDENTITY_MODULE_IDS).toEqual(
      expect.arrayContaining(["auth", "users", "roles", "permissions", "organizations"]),
    );
    const plan = resolveComposition(CATALOG, ["users"], "multi", COMPOSITION_GROUPS);
    expect(plan.errors).toEqual([]);
    expect(plan.resolved).toEqual(expect.arrayContaining([...IDENTITY_MODULE_IDS]));
    expect(plan.added.find((entry) => entry.id === "roles")?.requiredBy).toContain("users");
  });

  it("los nombres, modelos y relaciones declarados existen en el repositorio", () => {
    const schema = readFileSync(join(repoRoot, "apps/api/prisma/schema.prisma"), "utf8");
    const issues = verifyManifests(CATALOG, {
      schema,
      readFile: (path) => readFileSync(join(repoRoot, path), "utf8"),
      groups: COMPOSITION_GROUPS,
    });
    expect(issues).toEqual([]);
  });
});

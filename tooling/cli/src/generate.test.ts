import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { GenerationError } from "./generation/paths.js";
import { PUBLISHED_VERSIONS, generateProject, planGeneration, validateProjectName } from "./generate.js";
import { buildApiDockerfile, buildProductionCompose, buildWebDockerfile } from "./generation/config-files.js";
import { sha256 } from "./lifecycle/hash.js";
import { LOCK_FILE, parsePlatformLock } from "./lifecycle/lock.js";

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));
const created: string[] = [];

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "saint333-generate-"));
  created.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of created.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("validateProjectName", () => {
  it("acepta minúsculas, números y guiones", () => {
    expect(validateProjectName("tienda-ropa-2")).toBeNull();
  });

  it("rechaza nombres con mayúsculas, espacios o rutas", () => {
    expect(validateProjectName("Tienda")).not.toBeNull();
    expect(validateProjectName("mi app")).not.toBeNull();
    expect(validateProjectName("../fuera")).not.toBeNull();
  });

  it("rechaza nombres reservados por el sistema operativo", () => {
    expect(validateProjectName("con")).toContain("reservado");
    expect(validateProjectName("COM1")).not.toBeNull();
    expect(validateProjectName("lpt9")).toContain("reservado");
    expect(validateProjectName("console")).toBeNull();
  });
});

describe("planGeneration", () => {
  it("genera core + products con Prisma, migraciones y navegación coherentes", () => {
    const preview = planGeneration({
      targetDir: join(tempDir(), "tienda"),
      projectName: "tienda",
      modules: ["core", "products"],
      repoRoot,
    });
    const paths = new Set(preview.files.map((file) => file.path));
    expect(preview.plan.resolved).toEqual(
      expect.arrayContaining(["auth", "users", "categories", "products"]),
    );
    expect(preview.models).toEqual(expect.arrayContaining(["Category", "Product", "User", "Organization"]));
    expect(preview.models).not.toContain("Sale");
    expect(preview.tables).not.toContain("sales");
    expect(paths.has("apps/api/src/modules/products/products.controller.ts")).toBe(true);
    expect(paths.has("apps/web/app/catalog/products/page.tsx")).toBe(true);
    expect(paths.has("apps/api/src/modules/sales/sales.module.ts")).toBe(false);
    expect(preview.migrations.map((migration) => migration.name)).toEqual(
      expect.arrayContaining([
        "20261201025739_add_catalog_01_categories",
        "20261201025739_add_catalog_02_products",
      ]),
    );
    expect(preview.migrations.map((migration) => migration.sql).join("\n")).not.toContain(
      'CREATE TABLE "sales"',
    );

    const byPath = new Map(preview.files.map((file) => [file.path, file.origin]));
    expect(byPath.get("apps/api/src/modules/products/products.service.ts")).toBe(
      "apps/api/src/modules/products/products.service.ts",
    );

    // RLS multiempresa (ADR 046): contexto siempre, políticas solo de las tablas de la composición.
    expect(paths.has("apps/api/src/infrastructure/prisma/prisma.service.ts")).toBe(true);
    expect(paths.has("apps/api/src/infrastructure/prisma/tenant-context.ts")).toBe(true);
    expect(paths.has("apps/api/src/common/interceptors/tenant-context.interceptor.ts")).toBe(true);
    const rlsPaths = [...paths].filter((path) => path.includes("/2026121309000"));
    expect(rlsPaths).toEqual(
      expect.arrayContaining([
        "apps/api/prisma/migrations/20261213090000_rls_context/migration.sql",
        "apps/api/prisma/migrations/20261213090001_rls_categories/migration.sql",
        "apps/api/prisma/migrations/20261213090001_rls_products/migration.sql",
      ]),
    );
    // Sin el módulo de ventas no puede aparecer una migración de políticas para `sales`.
    expect(rlsPaths.some((path) => path.includes("_rls_sales"))).toBe(false);
  });

  it("genera un perfil de producción con imágenes, healthchecks y CI propio (AUD-009)", () => {
    const preview = planGeneration({
      targetDir: join(tempDir(), "produccion"),
      projectName: "produccion",
      modules: ["core"],
      repoRoot,
    });
    const paths = new Set(preview.files.map((file) => file.path));
    for (const path of [
      "docker/Dockerfile.api",
      "docker/Dockerfile.web",
      "docker-compose.prod.yml",
      ".dockerignore",
      ".github/workflows/ci.yml",
    ]) {
      expect(paths.has(path)).toBe(true);
    }
    const api = buildApiDockerfile();
    expect(api).toContain("AS build");
    expect(api).toContain("prisma migrate deploy");
    // El arranque provisiona el rol de runtime antes de servir: REQUIRE_RLS lo exige (ADR 046).
    expect(api).toContain("scripts/setup-db-roles.ts");
    expect(api).not.toContain("NODE_AUTH_TOKEN");
    expect(buildWebDockerfile()).toContain("NEXT_PUBLIC_API_URL");
    const compose = buildProductionCompose("produccion");
    expect(compose).toContain('COOKIE_SECURE: "true"');
    expect(compose).toContain("healthcheck");
    // El runtime usa el rol sujeto a RLS y las migraciones el propietario, ambas en el servicio.
    expect(compose).toContain(
      "DATABASE_URL: postgresql://${DB_RUNTIME_USER}:${DB_RUNTIME_PASSWORD}@postgres:5432/",
    );
    expect(compose).toContain(
      "MIGRATE_DATABASE_URL: postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@postgres:5432/",
    );
    // El runtime no puede usar el propietario: sería superusuario y RLS no protegería nada.
    expect(compose).not.toContain("\n      DATABASE_URL: postgresql://${POSTGRES_USER}");
  });

  it("no cambia el contenido de las migraciones de core al añadir módulos (F1)", () => {
    const core = planGeneration({
      targetDir: join(tempDir(), "core"),
      projectName: "core",
      modules: ["core"],
      repoRoot,
    });
    const withProducts = planGeneration({
      targetDir: join(tempDir(), "con-productos"),
      projectName: "con-productos",
      modules: ["core", "products"],
      repoRoot,
    });
    for (const migration of core.migrations) {
      const same = withProducts.migrations.find((candidate) => candidate.name === migration.name);
      expect(same?.sql).toBe(migration.sql);
    }
    expect(withProducts.migrations.map((migration) => migration.name)).toContain(
      "20261204120000_add_multi_tenancy_06_products",
    );
  });

  it("solo copia las pruebas transversales cuando la composición las soporta", () => {
    const isolationTest =
      "apps/api/src/modules/organizations/organization-isolation.integration.spec.ts";
    const partial = planGeneration({
      targetDir: join(tempDir(), "parcial"),
      projectName: "parcial",
      modules: ["core", "products"],
      repoRoot,
    });
    expect(partial.files.some((file) => file.path === isolationTest)).toBe(false);
    expect(partial.warnings.join("\n")).toContain(isolationTest);

    const complete = planGeneration({
      targetDir: join(tempDir(), "completa"),
      projectName: "completa",
      modules: [
        "core",
        "products",
        "customers",
        "suppliers",
        "warehouses",
        "inventory",
        "purchases",
        "sales",
        "reports",
        "variants",
      ],
      repoRoot,
    });
    expect(complete.files.some((file) => file.path === isolationTest)).toBe(true);
  });

  it("no escribe nada en disco (vista previa)", () => {
    const dir = tempDir();
    const target = join(dir, "preview");
    planGeneration({ targetDir: target, projectName: "preview", modules: ["core"], repoRoot });
    expect(existsSync(target)).toBe(false);
  });

  it("es determinista: los mismos argumentos producen los mismos archivos", () => {
    const options = {
      targetDir: join(tempDir(), "repetible"),
      projectName: "repetible",
      modules: ["core", "products"],
      repoRoot,
    };
    const first = planGeneration(options);
    const second = planGeneration(options);
    expect(second.files).toEqual(first.files);
    expect(second.models).toEqual(first.models);
    expect(second.tables).toEqual(first.tables);
    expect(second.migrations.map((migration) => migration.sql)).toEqual(
      first.migrations.map((migration) => migration.sql),
    );
  });

  it("respeta el tenancy single y no expone rutas de módulos no seleccionados", () => {
    const preview = planGeneration({
      targetDir: join(tempDir(), "unica"),
      projectName: "unica",
      modules: ["core"],
      tenancyMode: "single",
      repoRoot,
    });
    expect(preview.tenancyMode).toBe("single");
    expect(preview.manifests.some((manifest) => manifest.id === "sales")).toBe(false);
  });

  it("rechaza una selección inválida sin escribir", () => {
    const dir = tempDir();
    expect(() =>
      planGeneration({
        targetDir: join(dir, "mala"),
        projectName: "mala",
        modules: ["core", "facturacion"],
        repoRoot,
      }),
    ).toThrow(/Módulo desconocido/);
    expect(existsSync(join(dir, "mala"))).toBe(false);
  });

  it("rechaza una plantilla inexistente", () => {
    expect(() =>
      planGeneration({
        targetDir: join(tempDir(), "plantilla"),
        projectName: "plantilla",
        modules: ["core"],
        templateName: "no-existe",
        repoRoot,
      }),
    ).toThrow(/Plantilla no encontrada/);
  });
});

describe("generateProject", () => {
  it("escribe un proyecto independiente, con paquetes publicados y sin workspace", () => {
    const target = join(tempDir(), "inventario");
    const result = generateProject({
      targetDir: target,
      projectName: "inventario",
      modules: ["core", "products"],
      tenancyMode: "single",
      repoRoot,
    });

    expect(result.files.length).toBeGreaterThan(100);
    const webPackage = readFileSync(join(target, "apps/web/package.json"), "utf8");
    expect(webPackage).toContain('"@saint333/ui": "0.1.2"');
    expect(webPackage).not.toContain("workspace:");
    expect(webPackage).not.toContain("@saint333/config-");
    const apiPackage = readFileSync(join(target, "apps/api/package.json"), "utf8");
    expect(apiPackage).not.toContain("workspace:");

    const env = readFileSync(join(target, ".env.example"), "utf8");
    expect(env).toContain("TENANCY_MODE=single");
    expect(env).toContain("JWT_SECRET=");

    const schema = readFileSync(join(target, "apps/api/prisma/schema.prisma"), "utf8");
    expect(schema).toContain("model Product {");
    expect(schema).not.toContain("model Sale {");

    const seed = readFileSync(join(target, "apps/api/prisma/seed.ts"), "utf8");
    expect(seed).toContain('code: "products.read"');
    expect(seed).not.toContain('code: "sales.read"');

    const navigation = readFileSync(join(target, "apps/web/features/shell/navigation.ts"), "utf8");
    expect(navigation).toContain('href: "/catalog/products"');
    expect(navigation).not.toContain("/sales");

    const appModule = readFileSync(join(target, "apps/api/src/app.module.ts"), "utf8");
    expect(appModule).toContain("ProductsModule,");
    expect(appModule).not.toContain("SalesModule,");

    const readme = readFileSync(join(target, "README.md"), "utf8");
    expect(readme).toContain("# inventario");
    expect(readme).toContain("Modo de tenancy: **single**");
  });

  it("registra metadatos de procedencia y línea base", () => {
    const target = join(tempDir(), "metadatos");
    generateProject({
      targetDir: target,
      projectName: "metadatos",
      modules: ["core", "products"],
      repoRoot,
    });

    const lock = parsePlatformLock(readFileSync(join(target, LOCK_FILE), "utf8"));
    expect(lock.schemaVersion).toBe(1);
    expect(lock.template).toBe("app");
    expect(lock.tenancyMode).toBe("multi");
    const preview = planGeneration({
      targetDir: target,
      projectName: "metadatos",
      modules: ["core", "products"],
      repoRoot,
    });
    expect(Object.keys(lock.modules).sort()).toEqual([...preview.plan.resolved].sort());
    expect(Object.keys(lock.modules)).toContain("products");
    expect(lock.packages["@saint333/ui"]).toBe(PUBLISHED_VERSIONS["@saint333/ui"]);
    expect(lock.database.migrations.length).toBeGreaterThan(0);

    const schema = readFileSync(join(target, "apps/api/prisma/schema.prisma"), "utf8");
    expect(lock.database.schemaHash).toBe(sha256(schema));
    expect(lock.files["apps/api/prisma/schema.prisma"]?.owner).toBe("mergeable");
    expect(lock.files["README.md"]?.owner).toBe("user-owned");
    expect(lock.files["docker-compose.yml"]?.owner).toBe("managed");
    expect(lock.files[LOCK_FILE]).toBeUndefined();

    const schemaDigest = lock.files["apps/api/prisma/schema.prisma"]?.sha256 ?? "";
    expect(schemaDigest).toBe(sha256(schema));
    expect(existsSync(join(target, ".platform/baseline", schemaDigest))).toBe(true);
  });

  it("no sobrescribe un directorio existente con contenido", () => {
    const target = join(tempDir(), "ocupado");
    // Se crea primero un proyecto válido y se intenta regenerar encima.
    generateProject({ targetDir: target, projectName: "ocupado", modules: ["core"], repoRoot });
    expect(() =>
      generateProject({ targetDir: target, projectName: "ocupado", modules: ["core"], repoRoot }),
    ).toThrow(/ya existe y no está vacío/);
  });

  it("propaga los errores de composición sin dejar proyecto parcial", () => {
    const root = tempDir();
    const target = join(root, "incompleto");
    expect(() =>
      generateProject({
        targetDir: target,
        projectName: "incompleto",
        modules: ["core"],
        templateName: "no-existe",
        repoRoot,
      }),
    ).toThrow(GenerationError);
    expect(existsSync(target)).toBe(false);
  });
});

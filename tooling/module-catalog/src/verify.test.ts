import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CATALOG, COMPOSITION_GROUPS } from "./catalog.js";
import type { ModuleManifest } from "./contract.js";
import { verifyManifests } from "./verify.js";

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));
const schema = readFileSync(join(repoRoot, "apps/api/prisma/schema.prisma"), "utf8");
const readFile = (path: string): string => readFileSync(join(repoRoot, path), "utf8");

function manifest(id: string): ModuleManifest {
  const found = CATALOG.find((candidate) => candidate.id === id);
  if (!found) {
    throw new Error(`Módulo de prueba inexistente: ${id}`);
  }
  return structuredClone(found);
}

describe("verificación de manifiestos", () => {
  it("detecta un controller declarado que ya no existe", () => {
    const products = manifest("products");
    products.backend.controllers = ["ProductsControllerRenombrado"];

    const issue = verifyManifests([products], { schema, readFile }).find(
      (candidate) => candidate.code === "artifact" && candidate.module === "products",
    );

    expect(issue?.message).toContain("ProductsControllerRenombrado");
  });

  it("detecta un componente frontend declarado que ya no existe", () => {
    const products = manifest("products");
    products.frontend.components = ["ProductManagerRenombrado"];

    const issue = verifyManifests([products], { schema, readFile }).find(
      (candidate) => candidate.code === "artifact" && candidate.module === "products",
    );

    expect(issue?.message).toContain("ProductManagerRenombrado");
  });

  it("detecta una relación que el esquema no declara", () => {
    const products = manifest("products");
    products.database.relations = ["Product → Warehouse"];

    const issue = verifyManifests([products], { schema, readFile }).find(
      (candidate) => candidate.code === "relation" && candidate.module === "products",
    );

    expect(issue?.message).toContain("Product → Warehouse");
  });

  it("detecta una FK obligatoria cuyo modelo no aporta el cierre de dependencias", () => {
    const users = manifest("users");

    const issue = verifyManifests([users], { schema, readFile, groups: [] }).find(
      (candidate) => candidate.code === "model" && candidate.module === "users",
    );

    expect(issue?.message).toContain("UserRole.role");
  });

  it("acepta el catálogo real completo", () => {
    expect(verifyManifests(CATALOG, { schema, readFile, groups: COMPOSITION_GROUPS })).toEqual([]);
  });
});

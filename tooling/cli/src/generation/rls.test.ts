import { describe, expect, it } from "vitest";
import { composeRlsMigrations } from "./rls.js";

const knownTables = new Set(["products", "categories", "sales"]);
const tableModules = new Map([
  ["products", "products"],
  ["categories", "categories"],
  ["sales", "sales"],
]);

const sql = [
  "CREATE SCHEMA IF NOT EXISTS app;",
  "CREATE OR REPLACE FUNCTION app.current_org() RETURNS text LANGUAGE sql AS $$ SELECT 1 $$;",
  'ALTER TABLE "products" ENABLE ROW LEVEL SECURITY;',
  'ALTER TABLE "products" FORCE ROW LEVEL SECURITY;',
  'CREATE POLICY "products_tenant_isolation" ON "products" USING (organization_id = app.current_org());',
  'ALTER TABLE "categories" ENABLE ROW LEVEL SECURITY;',
  'ALTER TABLE "sales" ENABLE ROW LEVEL SECURITY;',
  "",
].join("\n");

function compose(modules: string[], composedTables: string[]) {
  return composeRlsMigrations({
    sql,
    knownTables,
    composedTables: new Set(composedTables),
    tableModules,
    moduleOrder: ["categories", "products", "sales"],
    modules: new Set(modules),
  });
}

describe("composeRlsMigrations", () => {
  it("incluye siempre el contexto y solo las tablas de la composición", () => {
    const result = compose(["products"], ["products"]);
    expect(result.files.map((file) => file.name)).toEqual([
      "20261213090000_rls_context",
      "20261213090001_rls_products",
    ]);
    const context = result.files[0]?.sql ?? "";
    expect(context).toContain("CREATE SCHEMA IF NOT EXISTS app");
    expect(context).toContain("app.current_org()");
    expect(context).not.toContain("products");

    const policies = result.files[1]?.sql ?? "";
    expect(policies).toContain('ALTER TABLE "products" ENABLE ROW LEVEL SECURITY');
    expect(policies).not.toContain("categories");
    // Una tabla fuera de la composición no deja sentencias huérfanas.
    expect(policies).not.toContain("sales");
  });

  it("deposita la política de cada tabla en el módulo de esa tabla", () => {
    const result = compose(["categories", "products"], ["categories", "products"]);
    expect(result.files.map((file) => file.name)).toEqual([
      "20261213090000_rls_context",
      "20261213090001_rls_categories",
      "20261213090001_rls_products",
    ]);
    const categories = result.files[1]?.sql ?? "";
    expect(categories).toContain('ALTER TABLE "categories" ENABLE ROW LEVEL SECURITY');
    expect(categories).not.toContain("products");
  });

  it("no genera políticas cuando la composición no tiene tablas con organización", () => {
    const result = compose(["products"], []);
    expect(result.files).toHaveLength(1);
    expect(result.files[0]?.name).toBe("20261213090000_rls_context");
    expect(result.warnings).toHaveLength(1);
  });

  it("falla si una tabla con RLS no la declara ningún módulo", () => {
    const sinDuenio = new Map(tableModules);
    sinDuenio.delete("products");
    expect(() =>
      composeRlsMigrations({
        sql,
        knownTables,
        composedTables: new Set(["products"]),
        tableModules: sinDuenio,
        moduleOrder: ["categories", "products", "sales"],
        modules: new Set(["products"]),
      }),
    ).toThrow(/ningún manifiesto declara/);
  });
});

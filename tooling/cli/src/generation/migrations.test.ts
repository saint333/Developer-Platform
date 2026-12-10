import { describe, expect, it } from "vitest";
import { composeMigrations, splitSqlStatements } from "./migrations.js";

const knownTables = new Set(["organizations", "categories", "products", "sales", "sale_lines"]);

const sql = `-- migración de prueba
CREATE TABLE "categories" (
  "id" TEXT NOT NULL,
  CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "products" (
  "id" TEXT NOT NULL,
  "category_id" TEXT,
  CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "products" ADD CONSTRAINT "products_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id");

CREATE TABLE "sales" (
  "id" TEXT NOT NULL,
  CONSTRAINT "sales_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "sales" ADD COLUMN "total" INTEGER;
`;

const tableModules = new Map([
  ["organizations", "organizations"],
  ["categories", "categories"],
  ["products", "products"],
  ["sales", "sales"],
  ["sale_lines", "sales"],
]);

const moduleOrder = ["organizations", "categories", "products", "sales"];

const baseOptions = {
  knownTables,
  tables: new Set(["categories", "products"]),
  enums: new Set<string>(),
  tableModules,
  enumModules: new Map<string, string>(),
  moduleOrder,
  modules: new Set(["categories", "products"]),
};

describe("splitSqlStatements", () => {
  it("separa por punto y coma fuera de cadenas y comentarios", () => {
    const chunks = splitSqlStatements(
      `-- comentario; con punto y coma\nSELECT 'a;b';\n/* bloque; */\nSELECT 1;`,
    );
    expect(chunks).toHaveLength(2);
    expect(chunks[0]?.text).toContain("SELECT 'a;b'");
    expect(chunks[1]?.text).toContain("SELECT 1");
  });

  it("no parte los bloques con dollar-quoting", () => {
    const chunks = splitSqlStatements(
      `DO $$\nDECLARE\n  missing BIGINT;\nBEGIN\n  SELECT COUNT(*) INTO missing FROM "products";\n  IF missing > 0 THEN\n    RAISE EXCEPTION 'faltan filas';\n  END IF;\nEND $$;\nSELECT 1;`,
    );
    expect(chunks).toHaveLength(2);
    expect(chunks[0]?.text).toContain("RAISE EXCEPTION");
    expect(chunks[0]?.text.endsWith("END $$;")).toBe(true);
  });
});

describe("composeMigrations", () => {
  it("divide la migración por módulo y conserva solo las tablas de la composición", () => {
    const composed = composeMigrations([{ name: "001_init", sql }], baseOptions);
    expect(composed.migrations.map((migration) => migration.name)).toEqual([
      "001_init_01_categories",
      "001_init_02_products",
    ]);
    const products = composed.migrations[1];
    expect(products?.sql).toContain('CREATE TABLE "products"');
    expect(products?.sql).toContain("products_category_id_fkey");
    expect(products?.sql).not.toContain('CREATE TABLE "sales"');
    expect(products?.sql).not.toContain('ALTER TABLE "sales"');
    expect([...composed.createdTables].sort()).toEqual(["categories", "products"]);
  });

  it("informa de las sentencias omitidas y adjunta las tablas creadas", () => {
    const composed = composeMigrations([{ name: "001_init", sql }], baseOptions);
    expect(composed.migrations[0]?.skipped).toBe(2);
    expect(composed.migrations.reduce((total, item) => total + item.statements, 0)).toBe(3);
  });

  it("conserva el nombre original cuando la migración pertenece a un solo módulo", () => {
    const composed = composeMigrations(
      [      { name: "002_sales", sql: 'CREATE TABLE "sales" ("id" TEXT NOT NULL);' }],
      { ...baseOptions, tables: new Set(["sales"]), modules: new Set(["sales"]) },
    );
    expect(composed.migrations.map((migration) => migration.name)).toEqual(["002_sales"]);
  });

  it("produce nombres y contenido estables al añadir módulos", () => {
    const core = composeMigrations([{ name: "001_init", sql }], {
      ...baseOptions,
      tables: new Set(["categories"]),
      modules: new Set(["categories"]),
    });
    const full = composeMigrations([{ name: "001_init", sql }], baseOptions);
    const corePart = core.migrations[0];
    const samePart = full.migrations.find((migration) => migration.name === corePart?.name);
    expect(corePart?.name).toBe("001_init_01_categories");
    expect(samePart?.sql).toBe(corePart?.sql);
  });

  it("atribuye una sentencia que toca dos módulos al módulo dependiente", () => {
    const composed = composeMigrations(
      [
        {
          name: "003_fk",
          sql: 'CREATE TABLE "categories" ("id" TEXT NOT NULL);\nCREATE TABLE "products" ("id" TEXT NOT NULL, "category_id" TEXT);\nALTER TABLE "products" ADD CONSTRAINT "products_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id");',
        },
      ],
      { ...baseOptions, tables: new Set(["categories", "products"]) },
    );
    expect(composed.migrations.map((migration) => migration.name)).toEqual([
      "003_fk_01_categories",
      "003_fk_02_products",
    ]);
    expect(composed.migrations[1]?.sql).toContain("products_category_id_fkey");
  });

  it("falla si el esquema compuesto tiene una tabla sin migración que la cree", () => {
    expect(() =>
      composeMigrations([{ name: "001_init", sql }], {
        ...baseOptions,
        tables: new Set(["categories", "products", "sale_lines"]),
      }),
    ).toThrow(/La tabla "sale_lines"/);
  });

  it("descarta las migraciones que se quedan sin sentencias", () => {
    const composed = composeMigrations(
      [{ name: "002_sales", sql: 'ALTER TABLE "sales" ADD COLUMN "x" INTEGER;' }],
      { ...baseOptions, tables: new Set() },
    );
    expect(composed.migrations).toEqual([]);
    expect(composed.warnings.join(" ")).toMatch(/sin sentencias aplicables/);
  });

  it("solo conserva los tipos enum incluidos y omite CREATE TYPE del resto", () => {
    const withTypes = `CREATE TYPE "SaleStatus" AS ENUM ('DRAFT');
CREATE TYPE "MovementType" AS ENUM ('IN');
CREATE TABLE "products" ("id" TEXT NOT NULL);
CREATE TABLE "sales" ("id" TEXT NOT NULL);`;
    const composed = composeMigrations([{ name: "003_types", sql: withTypes }], {
      ...baseOptions,
      tables: new Set(["products"]),
      enums: new Set(["MovementType"]),
      modules: new Set(["products"]),
      enumModules: new Map([
        ["SaleStatus", "sales"],
        ["MovementType", "products"],
      ]),
    });
    expect(composed.migrations.map((migration) => migration.name)).toEqual([
      "003_types_02_products",
    ]);
    expect(composed.migrations[0]?.sql).toContain('CREATE TYPE "MovementType"');
    expect(composed.migrations[0]?.sql).not.toContain('CREATE TYPE "SaleStatus"');
  });

  it("reconoce índices y restricciones por el prefijo de su tabla", () => {
    const withIndexes = `CREATE TABLE "products" ("id" TEXT NOT NULL);
DROP INDEX "products_sku_key";
DROP INDEX "sale_lines_product_id_idx";
ALTER TABLE "products" DROP CONSTRAINT "products_category_id_fkey";`;
    const composed = composeMigrations([{ name: "005_indexes", sql: withIndexes }], {
      ...baseOptions,
      tables: new Set(["products"]),
      modules: new Set(["products"]),
    });
    const migration = composed.migrations[0];
    expect(migration?.sql).toContain('DROP INDEX "products_sku_key"');
    expect(migration?.sql).not.toContain("sale_lines_product_id_idx");
    expect(migration?.sql).toContain("products_category_id_fkey");
  });

  it("descarta un bloque DO completo cuando toca una tabla ausente", () => {
    const withBlock = `DO $$\nBEGIN\n  DELETE FROM "sales";\nEND $$;\nCREATE TABLE "products" ("id" TEXT NOT NULL);`;
    const composed = composeMigrations([{ name: "004_block", sql: withBlock }], {
      ...baseOptions,
      tables: new Set(["products"]),
      modules: new Set(["products"]),
    });
    expect(composed.migrations[0]?.sql).not.toContain("DO $$");
    expect(composed.migrations[0]?.sql).toContain('CREATE TABLE "products"');
  });
});

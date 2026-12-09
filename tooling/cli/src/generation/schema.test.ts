import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { composePrismaSchema, parsePrismaSchema } from "./schema.js";

const repoRoot = fileURLToPath(new URL("../../../..", import.meta.url));
const schema = parsePrismaSchema(readFileSync(`${repoRoot}apps/api/prisma/schema.prisma`, "utf8"));

describe("parsePrismaSchema", () => {
  it("lee modelos, tablas, campos y enums del esquema real", () => {
    expect(schema.models.get("Product")?.table).toBe("products");
    expect(schema.models.get("User")?.fields.map((field) => field.name)).toContain("organizationMembers");
    expect([...schema.enums.keys()]).toEqual(
      expect.arrayContaining(["MovementType", "PurchaseStatus", "SaleStatus"]),
    );
    expect(schema.header).toContain("datasource db");
    expect(schema.header).not.toContain("model User");
  });
});

describe("composePrismaSchema", () => {
  it("incluye solo los modelos seleccionados y conserva el orden original", () => {
    const composed = composePrismaSchema(schema, ["Organization", "Category", "Product"]);
    expect([...composed.models].sort()).toEqual(["Category", "Organization", "Product"]);
    expect(composed.schema).toContain("model Product {");
    expect(composed.schema).not.toContain("model Sale {");
    expect([...composed.tables].sort()).toEqual(["categories", "organizations", "products"]);
    expect(composed.schema.indexOf("model Category {")).toBeLessThan(
      composed.schema.indexOf("model Product {"),
    );
  });

  it("elimina el lado inverso de una relación hacia un modelo ausente", () => {
    // ProductVariant no está en la composición: Product.variants debe desaparecer.
    const composed = composePrismaSchema(schema, ["Organization", "Category", "Product"]);
    expect(composed.schema).not.toContain("ProductVariant");
  });

  it("falla si una relación propietaria apunta a un modelo no incluido", () => {
    expect(() => composePrismaSchema(schema, ["Product"])).toThrow(/Relación incompleta en Product\.category/);
  });

  it("falla con un modelo declarado inexistente", () => {
    expect(() => composePrismaSchema(schema, ["Organization", "Inventario"])).toThrow(
      /Modelo Prisma declarado inexistente: Inventario/,
    );
  });

  it("acepta una selección con modelos repetidos sin duplicarlos", () => {
    const composed = composePrismaSchema(schema, ["Organization", "Category", "Product", "Product"]);
    expect(composed.schema.match(/model Product \{/g)).toHaveLength(1);
    expect([...composed.models].sort()).toEqual(["Category", "Organization", "Product"]);
  });

  it("mantiene las claves foráneas compuestas y organizationId (ADR 026)", () => {
    const composed = composePrismaSchema(schema, [
      "Organization",
      "Category",
      "Product",
      "Warehouse",
      "InventoryMovement",
      "User",
      "OrganizationMember",
      "UserRole",
      "Role",
      "RolePermission",
      "Permission",
      "AuditLog",
    ]);
    expect(composed.schema).toContain("organizationId");
    expect(composed.schema).toContain("fields: [organizationId, categoryId]");
    expect(composed.schema).toContain("references: [organizationId, id]");
  });

  it("incluye los enums usados por los modelos conservados", () => {
    const composed = composePrismaSchema(schema, [
      "Organization",
      "Warehouse",
      "Product",
      "Category",
      "InventoryMovement",
    ]);
    expect(composed.enumTypes).toEqual(["movement_type"]);
    expect(composed.schema).toContain("enum MovementType {");
    expect(composed.schema).not.toContain("enum SaleStatus {");
  });

  it("no genera modelos cuando la composición no declara ninguno", () => {
    const composed = composePrismaSchema(schema, []);
    expect(composed.models).toEqual([]);
    expect(composed.schema).toContain("datasource db");
    expect(composed.schema).not.toContain("model ");
  });
});

import { describe, expect, it } from "vitest";
import { parseModuleList, resolveModules } from "./modules.js";

describe("parseModuleList", () => {
  it("separa, recorta y elimina duplicados", () => {
    expect(parseModuleList(" core, users ,core,, inventory ")).toEqual(["core", "users", "inventory"]);
  });

  it("rechaza identificadores con formato inválido", () => {
    expect(() => parseModuleList("Users")).toThrow(/Módulo inválido/);
    expect(() => parseModuleList("product_variants")).toThrow(/Módulo inválido/);
  });
});

describe("resolveModules", () => {
  it("devuelve la selección en el orden del catálogo", () => {
    expect(resolveModules(["inventory", "products", "warehouses", "core"])).toEqual([
      "core",
      "products",
      "warehouses",
      "inventory",
    ]);
  });

  it("rechaza módulos desconocidos", () => {
    expect(() => resolveModules(["core", "facturacion"])).toThrow(/Módulo desconocido: "facturacion"/);
  });

  it("rechaza una selección sin las dependencias directas", () => {
    expect(() => resolveModules(["inventory"])).toThrow(/Faltan dependencias .*products, warehouses/);
  });

  it("detecta dependencias transitivas ausentes", () => {
    expect(() => resolveModules(["core", "movements"])).toThrow(/products, warehouses, inventory/);
  });

  it("acepta una selección con dependencias completas", () => {
    expect(() => resolveModules(["core", "products", "warehouses", "inventory", "sales", "customers"])).not.toThrow();
  });
});

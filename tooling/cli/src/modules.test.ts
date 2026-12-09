import { describe, expect, it } from "vitest";
import { MODULE_IDS, PRESET_IDS, parseModuleList, planModules, resolveModules } from "./modules.js";

describe("parseModuleList", () => {
  it("separa, recorta y elimina duplicados", () => {
    expect(parseModuleList(" core, users ,core,, inventory ")).toEqual(["core", "users", "inventory"]);
  });

  it("rechaza identificadores con formato inválido", () => {
    expect(() => parseModuleList("Users")).toThrow(/Módulo inválido/);
    expect(() => parseModuleList("product_variants")).toThrow(/Módulo inválido/);
  });

  it("enumera los identificadores válidos en el error", () => {
    expect(() => parseModuleList("Core")).toThrow(/Válidos: core, audit.*reports/);
  });
});

describe("catálogo del CLI", () => {
  it("solo ofrece módulos y presets que existen", () => {
    expect(MODULE_IDS).toContain("inventory");
    expect(MODULE_IDS).not.toContain("core");
    expect(PRESET_IDS).toContain("core");
    expect(MODULE_IDS).not.toEqual(expect.arrayContaining(["units", "movements", "transfers"]));
  });
});

describe("resolveModules", () => {
  it("expande el preset core y coloca cada módulo después de sus dependencias", () => {
    const resolved = resolveModules(["core", "inventory"]);
    expect(resolved).toEqual(expect.arrayContaining(["auth", "users", "files", "products", "inventory"]));
    expect(resolved.indexOf("products")).toBeLessThan(resolved.indexOf("inventory"));
    expect(resolved.indexOf("categories")).toBeLessThan(resolved.indexOf("products"));
  });

  it("rechaza módulos desconocidos", () => {
    expect(() => resolveModules(["core", "facturacion"])).toThrow(/Módulo desconocido: "facturacion"/);
  });

  it("añade las dependencias que faltan en vez de fallar", () => {
    const plan = planModules(["inventory"]);
    expect(plan.errors).toEqual([]);
    expect(plan.added.map((added) => added.id)).toEqual(
      expect.arrayContaining(["audit", "categories", "products", "warehouses"]),
    );
    expect(plan.order).toContain("inventory");
  });

  it("es determinista con la misma selección", () => {
    expect(resolveModules(["sales", "purchases"])).toEqual(resolveModules(["purchases", "sales"]));
  });

  it("acepta una selección completa con dependencias presentes", () => {
    expect(() =>
      resolveModules(["core", "products", "warehouses", "inventory", "sales", "customers"]),
    ).not.toThrow();
  });
});

describe("planModules", () => {
  it("explica el orden y las dependencias añadidas", () => {
    const plan = planModules(["sales"]);
    expect(plan.errors).toEqual([]);
    expect(plan.requested).toEqual(["sales"]);
    expect(plan.order.at(-1)).toBe("sales");
    expect(plan.added.find((added) => added.id === "customers")?.requiredBy).toEqual(["sales"]);
  });

  it("devuelve errores en el plan cuando el preset no existe", () => {
    const plan = planModules(["core", "noexiste"]);
    expect(plan.errors.join(" ")).toMatch(/Módulo desconocido/);
    expect(plan.order).toEqual([]);
  });
});

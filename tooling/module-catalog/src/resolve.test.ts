import { describe, expect, it } from "vitest";
import type { ModuleManifestInput } from "./contract.js";
import { moduleManifestSchema } from "./contract.js";
import { assertValidManifests } from "./validate.js";
import { expandPresets, resolveComposition } from "./resolve.js";

function manifest(overrides: Partial<ModuleManifestInput> & { id: string }): ModuleManifestInput {
  return {
    name: overrides.id,
    description: `Módulo ${overrides.id} para las pruebas del resolver.`,
    version: "0.1.0",
    category: "cross-cutting",
    status: "stable",
    security: {
      authentication: "required",
      organizationContext: "not-applicable",
      isolation: "none",
      tenancyModes: ["single", "multi"],
    },
    ...overrides,
  };
}

const CATALOG = assertValidManifests([
  manifest({ id: "audit" }),
  manifest({ id: "categories", dependencies: { required: [{ id: "audit" }] } }),
  manifest({ id: "products", dependencies: { required: [{ id: "categories" }] } }),
  manifest({ id: "warehouses", dependencies: { required: [{ id: "audit" }] } }),
  manifest({
    id: "inventory",
    dependencies: { required: [{ id: "products" }, { id: "warehouses" }] },
  }),
  manifest({ id: "reports", dependencies: { required: [{ id: "inventory" }] } }),
]);

describe("resolveComposition", () => {
  it("añade dependencias obligatorias y transitivas explicando quién las exige", () => {
    const plan = resolveComposition(CATALOG, ["reports"]);
    expect(plan.errors).toEqual([]);
    expect(plan.resolved).toEqual([
      "audit",
      "categories",
      "products",
      "warehouses",
      "inventory",
      "reports",
    ]);
    const products = plan.added.find((added) => added.id === "products");
    expect(products?.requiredBy).toEqual(["inventory"]);
    const audit = plan.added.find((added) => added.id === "audit");
    expect(audit?.requiredBy).toEqual(["categories", "warehouses"]);
  });

  it("ordena cada módulo después de sus dependencias", () => {
    const plan = resolveComposition(CATALOG, ["reports"]);
    expect(plan.order.indexOf("categories")).toBeLessThan(plan.order.indexOf("products"));
    expect(plan.order.indexOf("products")).toBeLessThan(plan.order.indexOf("inventory"));
    expect(plan.order.indexOf("inventory")).toBeLessThan(plan.order.indexOf("reports"));
  });

  it("es determinista con la misma entrada y catálogo", () => {
    const first = resolveComposition(CATALOG, ["inventory", "reports"]);
    const second = resolveComposition(CATALOG, ["inventory", "reports"]);
    expect(first).toEqual(second);
  });

  it("no añade dependencias opcionales", () => {
    const catalog = assertValidManifests([
      manifest({ id: "audit" }),
      manifest({ id: "products", dependencies: { optional: [{ id: "audit" }] } }),
    ]);
    const plan = resolveComposition(catalog, ["products"]);
    expect(plan.resolved).toEqual(["products"]);
    expect(plan.added).toEqual([]);
  });

  it("avisa cuando una dependencia opcional está incluida", () => {
    const catalog = assertValidManifests([
      manifest({ id: "audit" }),
      manifest({ id: "products", dependencies: { optional: [{ id: "audit" }] } }),
    ]);
    const plan = resolveComposition(catalog, ["products", "audit"]);
    expect(plan.warnings.join(" ")).toMatch(/opcional/);
  });

  it("informa módulos desconocidos con los disponibles", () => {
    const plan = resolveComposition(CATALOG, ["facturacion"]);
    expect(plan.errors).toHaveLength(1);
    expect(plan.errors[0]).toMatch(/Módulo desconocido: "facturacion"/);
    expect(plan.resolved).toEqual([]);
  });

  it("detecta incompatibilidades solo cuando ambos están en la composición", () => {
    const catalog = assertValidManifests([
      manifest({ id: "a" }),
      manifest({
        id: "b",
        dependencies: { incompatibleWith: [{ id: "a", reason: "duplican la tabla" }] },
      }),
    ]);
    expect(resolveComposition(catalog, ["a"]).errors).toEqual([]);
    expect(resolveComposition(catalog, ["a", "b"]).errors.join(" ")).toMatch(/incompatible/);
  });

  it("detecta versiones incompatibles al resolver", () => {
    // Se normalizan sin la validación cruzada para que el resolver sea quien detecte el fallo.
    const catalog = [
      manifest({ id: "audit", version: "0.1.0" }),
      manifest({
        id: "products",
        dependencies: { required: [{ id: "audit", version: "^0.2.0" }] },
      }),
    ].map((entry) => moduleManifestSchema.parse(entry));
    const plan = resolveComposition(catalog, ["products"]);
    expect(plan.errors.join(" ")).toMatch(/requiere "audit" \^0\.2\.0/);
  });

  it("rechaza modos de tenancy no declarados por un módulo", () => {
    const catalog = assertValidManifests([
      manifest({
        id: "singleonly",
        security: {
          authentication: "required",
          organizationContext: "not-applicable",
          isolation: "none",
          tenancyModes: ["single"],
        },
      }),
    ]);
    expect(resolveComposition(catalog, ["singleonly"], "single").errors).toEqual([]);
    expect(resolveComposition(catalog, ["singleonly"], "multi").errors.join(" ")).toMatch(
      /no admite el modo de tenancy "multi"/,
    );
  });

  it("rechaza un catálogo con ciclos antes de componer", () => {
    const catalog = assertValidManifests([manifest({ id: "a" }), manifest({ id: "b" })]);
    const cyclic = catalog.map((entry) =>
      entry.id === "a"
        ? {
            ...entry,
            dependencies: { ...entry.dependencies, required: [{ id: "b", version: "*" }] },
          }
        : {
            ...entry,
            dependencies: { ...entry.dependencies, required: [{ id: "a", version: "*" }] },
          },
    );
    const plan = resolveComposition(cyclic, ["a"]);
    expect(plan.errors.join(" ")).toMatch(/Ciclo/);
  });
});

describe("expandPresets", () => {
  const presets = [{ id: "core", label: "Núcleo", modules: ["audit", "auth"] }];

  it("sustituye el preset por sus módulos sin duplicados", () => {
    expect(expandPresets(["core", "auth", "products"], presets)).toEqual({
      modules: ["audit", "auth", "products"],
      presets: ["core"],
    });
  });

  it("deja pasar los identificadores que no son presets", () => {
    expect(expandPresets(["products"], presets)).toEqual({ modules: ["products"], presets: [] });
  });
});

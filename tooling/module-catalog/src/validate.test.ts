import { describe, expect, it } from "vitest";
import type { ModuleManifestInput } from "./contract.js";
import { ModuleContractError, assertValidManifests, validateManifests } from "./validate.js";

function manifest(overrides: Partial<ModuleManifestInput> & { id: string }): ModuleManifestInput {
  return {
    name: overrides.id,
    description: `Módulo ${overrides.id} para las pruebas del catálogo.`,
    version: "0.1.0",
    category: "business",
    status: "stable",
    security: {
      authentication: "required",
      organizationContext: "required",
      isolation: "organization",
      tenancyModes: ["single", "multi"],
    },
    ...overrides,
  };
}

function codes(inputs: readonly ModuleManifestInput[]): string[] {
  return validateManifests(inputs).map((issue) => issue.code);
}

describe("validateManifests", () => {
  it("acepta un catálogo coherente", () => {
    expect(
      codes([
        manifest({ id: "audit", category: "cross-cutting" }),
        manifest({
          id: "products",
          dependencies: { required: [{ id: "audit" }] },
        }),
      ]),
    ).toEqual([]);
  });

  it("detecta identificadores duplicados", () => {
    expect(codes([manifest({ id: "products" }), manifest({ id: "products" })])).toContain(
      "duplicate",
    );
  });

  it("detecta dependencias inexistentes y dependencias propias", () => {
    expect(
      codes([manifest({ id: "sales", dependencies: { required: [{ id: "facturacion" }] } })]),
    ).toContain("unknown-module");
    expect(
      codes([manifest({ id: "sales", dependencies: { required: [{ id: "sales" }] } })]),
    ).toContain("self-dependency");
  });

  it("detecta ciclos de dependencias obligatorias", () => {
    const issues = validateManifests([
      manifest({ id: "a", dependencies: { required: [{ id: "b" }] } }),
      manifest({ id: "b", dependencies: { required: [{ id: "a" }] } }),
    ]);
    const cycle = issues.find((issue) => issue.code === "cycle");
    expect(cycle?.message).toMatch(/a → b → a|b → a → b/);
  });

  it("acepta una incompatibilidad entre módulos existentes y rechaza una referencia inexistente", () => {
    expect(
      codes([
        manifest({
          id: "a",
          dependencies: { incompatibleWith: [{ id: "b", reason: "duplican la misma tabla" }] },
        }),
        manifest({ id: "b" }),
      ]),
    ).toEqual([]);
    expect(
      codes([
        manifest({
          id: "a",
          dependencies: { incompatibleWith: [{ id: "c", reason: "no existe" }] },
        }),
      ]),
    ).toContain("unknown-module");
  });

  it("rechaza versiones que no cumplen el rango requerido", () => {
    const issues = validateManifests([
      manifest({ id: "audit", version: "0.1.0", category: "cross-cutting" }),
      manifest({
        id: "products",
        dependencies: { required: [{ id: "audit", version: "^0.2.0" }] },
      }),
    ]);
    expect(issues.some((issue) => issue.code === "version")).toBe(true);
  });

  it("rechaza rangos de versión con sintaxis inválida", () => {
    const issues = validateManifests([
      manifest({ id: "audit", category: "cross-cutting" }),
      manifest({
        id: "products",
        dependencies: { required: [{ id: "audit", version: "última" }] },
      }),
    ]);
    expect(issues.some((issue) => issue.code === "version")).toBe(true);
  });

  it("exige contexto de organización y aislamiento en módulos de negocio", () => {
    const issues = validateManifests([
      {
        id: "products",
        name: "Productos",
        description: "Productos sin aislamiento, para comprobar la regla de tenancy.",
        version: "0.1.0",
        category: "business",
        status: "stable",
        security: {
          authentication: "required",
          organizationContext: "not-applicable",
          isolation: "none",
          tenancyModes: ["single", "multi"],
        },
      },
    ]);
    const tenancy = issues.filter((issue) => issue.code === "tenancy");
    expect(tenancy).toHaveLength(2);
  });

  it("exige declarar compatibilidad explícita con single, multi o ambos", () => {
    expect(
      codes([
        manifest({
          id: "audit",
          category: "cross-cutting",
          security: {
            authentication: "required",
            organizationContext: "optional",
            isolation: "organization",
            tenancyModes: ["multi"],
          },
        }),
      ]),
    ).toEqual([]);
    expect(
      validateManifests([
        {
          id: "audit",
          name: "Auditoría",
          description: "Auditoría sin modo de tenancy declarado para probar la validación.",
          version: "0.1.0",
          category: "cross-cutting",
          status: "stable",
          security: {
            authentication: "required",
            organizationContext: "optional",
            isolation: "organization",
          },
        },
      ]).some((issue) => issue.code === "schema"),
    ).toBe(true);
  });

  it("expone todos los problemas en un ModuleContractError", () => {
    expect(() =>
      assertValidManifests([manifest({ id: "products" }), manifest({ id: "products" })]),
    ).toThrow(ModuleContractError);
  });
});

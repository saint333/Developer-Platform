import { describe, expect, it } from "vitest";
import { moduleManifestSchema } from "./contract.js";

const validManifest = {
  id: "sample",
  name: "Ejemplo",
  description: "Módulo de ejemplo para las pruebas del contrato.",
  version: "0.1.0",
  category: "business",
  status: "stable",
  security: {
    authentication: "required",
    organizationContext: "required",
    isolation: "organization",
    tenancyModes: ["single", "multi"],
  },
};

describe("moduleManifestSchema", () => {
  it("acepta un manifiesto mínimo y completa los arrays omitidos", () => {
    const parsed = moduleManifestSchema.parse(validManifest);
    expect(parsed.dependencies.required).toEqual([]);
    expect(parsed.backend.files).toEqual([]);
    expect(parsed.frontend.navigation).toEqual([]);
    expect(parsed.database.models).toEqual([]);
    expect(parsed.quality.unitTests).toEqual([]);
  });

  it("rechaza identificadores con separadores o mayúsculas", () => {
    expect(() =>
      moduleManifestSchema.parse({ ...validManifest, id: "product_variants" }),
    ).toThrow();
    expect(() => moduleManifestSchema.parse({ ...validManifest, id: "Products" })).toThrow();
  });

  it("rechaza versiones que no son SemVer y descripciones demasiado cortas", () => {
    expect(() => moduleManifestSchema.parse({ ...validManifest, version: "1.0" })).toThrow();
    expect(() => moduleManifestSchema.parse({ ...validManifest, description: "corta" })).toThrow();
  });

  it("rechaza permisos sin formato recurso.acción", () => {
    expect(() =>
      moduleManifestSchema.parse({
        ...validManifest,
        security: { ...validManifest.security, permissions: ["products"] },
      }),
    ).toThrow(/recurso\.acción/);
  });

  it("rechaza campos desconocidos para que un error de escritura no pase inadvertido", () => {
    expect(() => moduleManifestSchema.parse({ ...validManifest, prototipo: true })).toThrow();
  });
});

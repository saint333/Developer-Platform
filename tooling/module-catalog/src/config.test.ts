import { describe, expect, it } from "vitest";
import { CATALOG, PRESETS } from "./catalog.js";
import { buildPlatformConfig, validatePlatformConfig } from "./config.js";

describe("platform.config.json", () => {
  it("acepta una configuración con módulos reales y resuelve sus dependencias", () => {
    const result = validatePlatformConfig(
      { name: "tienda", template: "app", modules: ["inventory"] },
      CATALOG,
      PRESETS,
    );
    expect(result.ok).toBe(true);
    expect(result.plan?.resolved).toEqual(
      expect.arrayContaining(["audit", "categories", "products", "warehouses", "inventory"]),
    );
    expect(result.plan?.errors).toEqual([]);
  });

  it("acepta el preset core por compatibilidad con proyectos anteriores", () => {
    const result = validatePlatformConfig(
      { name: "almacen", template: "app", modules: ["core"] },
      CATALOG,
      PRESETS,
    );
    expect(result.ok).toBe(true);
    expect(result.plan?.resolved).toContain("auth");
  });

  it("rechaza módulos que no existen en el catálogo", () => {
    const result = validatePlatformConfig(
      { name: "x", template: "app", modules: ["facturacion"] },
      CATALOG,
      PRESETS,
    );
    expect(result.ok).toBe(false);
    expect(result.issues.join(" ")).toMatch(/Módulo desconocido/);
  });

  it("usa multi por defecto y rechaza modos no soportados por un módulo", () => {
    const legacy = validatePlatformConfig(
      { name: "tienda", template: "app", modules: ["inventory"] },
      CATALOG,
      PRESETS,
    );
    expect(legacy.ok).toBe(true);

    const singleOnlyCatalog = CATALOG.map((manifest) =>
      manifest.id === "inventory"
        ? { ...manifest, security: { ...manifest.security, tenancyModes: ["single" as const] } }
        : manifest,
    );
    const incompatible = validatePlatformConfig(
      { name: "tienda", template: "app", modules: ["inventory"], tenancyMode: "multi" },
      singleOnlyCatalog,
      PRESETS,
    );
    expect(incompatible.ok).toBe(false);
    expect(incompatible.issues.join(" ")).toMatch(/no admite el modo de tenancy/);
  });

  it("rechaza un formato inválido", () => {
    expect(validatePlatformConfig({ name: "x", modules: [] }, CATALOG, PRESETS).ok).toBe(false);
    expect(validatePlatformConfig("no es json", CATALOG, PRESETS).ok).toBe(false);
    expect(
      validatePlatformConfig(
        { name: "x", template: "app", modules: ["health"], tenancyMode: "tenant" },
        CATALOG,
        PRESETS,
      ).ok,
    ).toBe(false);
  });

  it("construye la configuración que escribe el CLI", () => {
    expect(buildPlatformConfig("tienda", "app", ["audit", "auth"])).toEqual({
      name: "tienda",
      template: "app",
      modules: ["audit", "auth"],
      tenancyMode: "multi",
    });
    expect(buildPlatformConfig("tienda", "app", ["audit", "auth"], "single").tenancyMode).toBe(
      "single",
    );
  });
});

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { CATALOG } from "@saint333/module-catalog";
import { GenerationError } from "./generation/paths.js";
import { generateProject, planGeneration } from "./generate.js";
import { parseModuleList } from "./modules.js";

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));
const created: string[] = [];

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "saint333-matrix-"));
  created.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of created.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

/**
 * Composición de referencia de Tier 1: selección y número de módulos resueltos. Los recuentos
 * son intencionadamente exactos: si un manifiesto añade o pierde una dependencia, la matriz falla.
 */
const TIER_ONE = [
  { modules: ["core"], expected: 9 },
  { modules: ["core", "products"], expected: 11 },
  { modules: ["core", "inventory"], expected: 13 },
  { modules: ["core", "customers", "suppliers"], expected: 11 },
  { modules: ["core", "purchases", "suppliers"], expected: 15 },
  { modules: CATALOG.map((manifest) => manifest.id), expected: 19 },
] as const;

describe("matriz Tier 1 de composiciones válidas", () => {
  for (const composition of TIER_ONE) {
    const label = composition.modules.join("+");
    it(`genera ${label} con ${String(composition.expected)} módulos`, () => {
      const preview = planGeneration({
        targetDir: join(tempDir(), "proyecto"),
        projectName: "proyecto",
        modules: composition.modules,
        repoRoot,
      });

      expect(preview.plan.errors).toEqual([]);
      expect(preview.plan.resolved).toHaveLength(composition.expected);
      expect(new Set(preview.files.map((file) => file.path)).size).toBe(preview.files.length);
      expect(preview.models.length).toBeGreaterThan(0);
      expect(new Set(preview.models).size).toBe(preview.models.length);
      expect(preview.migrations.length).toBeGreaterThan(0);
      expect(preview.tables.length).toBeGreaterThan(0);
    });
  }
});

describe("matriz Tier 1 de entradas inválidas", () => {
  it("rechaza un módulo que no existe", () => {
    expect(() =>
      planGeneration({
        targetDir: join(tempDir(), "desconocido"),
        projectName: "desconocido",
        modules: ["core", "clinical"],
        repoRoot,
      }),
    ).toThrow(/Módulo desconocido/);
  });

  it("rechaza un identificador mal formado antes de resolver", () => {
    expect(() => parseModuleList("Core")).toThrow(/Módulo inválido/);
  });

  it("rechaza una composición sin tablas ni migraciones", () => {
    expect(() =>
      planGeneration({
        targetDir: join(tempDir(), "sin-esquema"),
        projectName: "sin-esquema",
        modules: ["health"],
        repoRoot,
      }),
    ).toThrow(/no incluye ningún módulo con migraciones/);
  });

  it("rechaza un nombre reservado por el sistema operativo", () => {
    expect(() =>
      planGeneration({
        targetDir: join(tempDir(), "con"),
        projectName: "con",
        modules: ["core"],
        repoRoot,
      }),
    ).toThrow(/reservado/);
  });

  it("rechaza una plantilla inexistente", () => {
    expect(() =>
      planGeneration({
        targetDir: join(tempDir(), "plantilla"),
        projectName: "plantilla",
        modules: ["core"],
        templateName: "no-existe",
        repoRoot,
      }),
    ).toThrow(GenerationError);
  });

  it("no escribe si el destino ya tiene contenido", () => {
    const target = join(tempDir(), "ocupado");
    mkdirSync(target);
    writeFileSync(join(target, "existente.txt"), "contenido", "utf8");

    expect(() =>
      generateProject({ targetDir: target, projectName: "ocupado", modules: ["core"], repoRoot }),
    ).toThrow(/ya existe y no está vacío/);
  });

  it("no escribe si el destino es un archivo", () => {
    const root = tempDir();
    const target = join(root, "archivo");
    writeFileSync(target, "contenido", "utf8");

    expect(() =>
      generateProject({ targetDir: target, projectName: "archivo", modules: ["core"], repoRoot }),
    ).toThrow(/no es un directorio/);
  });
});

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { filterSeedPermissions, parseSeedPermissions } from "./seed.js";

const repoRoot = fileURLToPath(new URL("../../../..", import.meta.url));
const seed = readFileSync(`${repoRoot}apps/api/prisma/seed.ts`, "utf8");

describe("parseSeedPermissions", () => {
  it("lee los permisos reales del seed con su descripción", () => {
    const permissions = parseSeedPermissions(seed);
    expect(permissions.length).toBeGreaterThan(30);
    expect(permissions).toContainEqual(
      expect.objectContaining({ code: "users.read", description: "Listar y ver usuarios" }),
    );
    expect(permissions).toContainEqual(
      expect.objectContaining({
        code: "organizations.manage",
        description: "Editar la organización y gestionar sus miembros",
      }),
    );
  });
});

describe("rol de sistema VIEWER del seed", () => {
  const start = seed.indexOf("const VIEWER_PERMISSION_CODES = [");
  const block = start === -1 ? "" : seed.slice(start, seed.indexOf("\n];", start));
  const codes = [...block.matchAll(/^\s*"([^"]+)",$/gm)].map((match) => String(match[1]));

  it("existe, porque addMember lo concede al añadir un miembro sin rol (ADR 039)", () => {
    expect(block).not.toBe("");
    expect(seed).toContain('"VIEWER"');
    expect(seed).toContain('"Solo lectura"');
    expect(codes.length).toBeGreaterThan(5);
  });

  it("solo concede permisos de lectura", () => {
    expect(codes.filter((code) => !code.endsWith(".read"))).toEqual([]);
  });

  it("sobrevive al filtrado por módulos de la generación", () => {
    const filtered = filterSeedPermissions(seed, ["products.read"]);
    expect(filtered).toContain("VIEWER_PERMISSION_CODES");
    expect(filtered).toContain('"Solo lectura"');
  });
});

describe("filterSeedPermissions", () => {
  it("conserva solo los permisos de los módulos seleccionados", () => {
    const filtered = filterSeedPermissions(seed, ["products.read", "sales.confirm"]);
    expect(filtered).toContain('code: "products.read"');
    expect(filtered).toContain('code: "sales.confirm"');
    expect(filtered).not.toContain('code: "users.read"');
    expect(filtered).toContain("const PERMISSIONS = [");
  });

  it("mantiene el resto del seed intacto (administrador, organización, argon2id)", () => {
    const filtered = filterSeedPermissions(seed, ["products.read"]);
    expect(filtered).toContain("SUPER_ADMIN");
    expect(filtered).toContain("DEFAULT_ORGANIZATION_ID");
    expect(filtered).toContain("argon2id");
  });

  it("falla si un manifiesto declara un permiso que el seed no conoce", () => {
    expect(() => filterSeedPermissions(seed, ["products.inventado"])).toThrow(
      /Permiso declarado en un manifiesto pero ausente del seed/,
    );
  });

  it("acepta una selección vacía de permisos", () => {
    const filtered = filterSeedPermissions(seed, []);
    expect(filtered).toContain("const PERMISSIONS = [];");
  });
});

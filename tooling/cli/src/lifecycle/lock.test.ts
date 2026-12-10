import { describe, expect, it } from "vitest";
import { sha256 } from "./hash.js";
import {
  BASELINE_DIR,
  LOCK_FILE,
  buildLock,
  isMetadataPath,
  parsePlatformLock,
  serializeLock,
  type BuildLockInput,
} from "./lock.js";

const input: BuildLockInput = {
  generatedAt: "2026-12-09T10:00:00.000Z",
  template: "app",
  tenancyMode: "multi",
  modules: [
    { id: "core", version: "0.1.0" },
    { id: "products", version: "0.1.0" },
  ],
  packages: { "@saint333/ui": "0.1.2", "@saint333/layouts": "0.1.2" },
  migrations: ["20260101000000_init", "20260102000000_products"],
  schemaContent: "model Product {}\n",
  files: [
    { path: "README.md", content: "# app\n" },
    { path: "platform.config.json", content: "{}\n" },
    { path: "apps/api/prisma/schema.prisma", content: "model Product {}\n" },
    { path: "apps/api/src/app.module.ts", content: "export class AppModule {}\n" },
  ],
};

describe("buildLock", () => {
  it("registra la composición, los paquetes y las migraciones", () => {
    const { lock } = buildLock(input);
    expect(lock.schemaVersion).toBe(1);
    expect(lock.generatedAt).toBe(input.generatedAt);
    expect(lock.template).toBe("app");
    expect(lock.tenancyMode).toBe("multi");
    expect(lock.modules).toEqual({ core: { version: "0.1.0" }, products: { version: "0.1.0" } });
    expect(lock.packages).toEqual(input.packages);
    expect(lock.database.provider).toBe("postgresql");
    expect(lock.database.migrations).toEqual(input.migrations);
    expect(lock.database.schemaHash).toBe(sha256(input.schemaContent));
    expect(lock.platform.generator).toMatch(/^@saint333\/create-app@/);
  });

  it("registra el hash y el owner de cada archivo del proyecto", () => {
    const { lock } = buildLock(input);
    expect(Object.keys(lock.files).sort()).toEqual([
      "README.md",
      "apps/api/prisma/schema.prisma",
      "apps/api/src/app.module.ts",
      "platform.config.json",
    ]);
    expect(lock.files["README.md"]).toEqual({
      sha256: sha256("# app\n"),
      owner: "user-owned",
    });
    expect(lock.files["platform.config.json"]?.owner).toBe("managed");
    expect(lock.files["apps/api/prisma/schema.prisma"]?.owner).toBe("mergeable");
  });

  it("no incluye el propio lock ni los blobs de la línea base", () => {
    const { lock } = buildLock({
      ...input,
      files: [
        ...input.files,
        { path: LOCK_FILE, content: "{}\n" },
        { path: `${BASELINE_DIR}/${"a".repeat(64)}`, content: "x" },
      ],
    });
    expect(lock.files[LOCK_FILE]).toBeUndefined();
    expect(Object.keys(lock.files).some((path) => path.startsWith(`${BASELINE_DIR}/`))).toBe(false);
  });

  it("deduplica la línea base por contenido", () => {
    const { baseline } = buildLock({
      ...input,
      files: [
        { path: "a.txt", content: "igual\n" },
        { path: "b.txt", content: "igual\n" },
        { path: "c.txt", content: "distinto\n" },
      ],
    });
    expect(baseline).toHaveLength(2);
    expect(baseline.map((blob) => blob.path)).toEqual([
      `${BASELINE_DIR}/${sha256("distinto\n")}`,
      `${BASELINE_DIR}/${sha256("igual\n")}`,
    ]);
  });

  it("es determinista: el mismo proyecto produce el mismo lock y la misma línea base", () => {
    const first = buildLock(input);
    const second = buildLock({ ...input, files: [...input.files].reverse() });
    expect(second.lock).toEqual(first.lock);
    expect(second.baseline).toEqual(first.baseline);
  });
});

describe("serializeLock y parsePlatformLock", () => {
  it("hacen un viaje de ida y vuelta sin pérdida", () => {
    const { lock } = buildLock(input);
    expect(parsePlatformLock(serializeLock(lock))).toEqual(lock);
  });

  it("rechaza JSON inválido", () => {
    expect(() => parsePlatformLock("{")).toThrow(/no es JSON válido/);
  });

  it("rechaza un hash que no es SHA-256", () => {
    const { lock } = buildLock(input);
    const broken = JSON.parse(serializeLock(lock)) as {
      files: Record<string, { sha256: string; owner: string }>;
    };
    const readme = broken.files["README.md"];
    if (!readme) {
      throw new Error("El lock de prueba no registra README.md");
    }
    readme.sha256 = "abc";
    expect(() => parsePlatformLock(JSON.stringify(broken))).toThrow(/SHA-256/);
  });

  it("rechaza un owner desconocido", () => {
    const { lock } = buildLock(input);
    const broken = JSON.parse(serializeLock(lock)) as {
      files: Record<string, { sha256: string; owner: string }>;
    };
    const readme = broken.files["README.md"];
    if (!readme) {
      throw new Error("El lock de prueba no registra README.md");
    }
    readme.owner = "platform";
    expect(() => parsePlatformLock(JSON.stringify(broken))).toThrow(/owner/);
  });

  it("rechaza una versión de esquema distinta", () => {
    const { lock } = buildLock(input);
    const broken = { ...lock, schemaVersion: 2 };
    expect(() => parsePlatformLock(JSON.stringify(broken))).toThrow(/schemaVersion/);
  });
});

describe("isMetadataPath", () => {
  it("identifica el lock y la línea base, y nada más", () => {
    expect(isMetadataPath(LOCK_FILE)).toBe(true);
    expect(isMetadataPath(`${BASELINE_DIR}/${"a".repeat(64)}`)).toBe(true);
    expect(isMetadataPath("platform.config.json")).toBe(false);
    expect(isMetadataPath("apps/api/prisma/schema.prisma")).toBe(false);
  });
});

import { describe, expect, it, vi } from "vitest";
import type { PlatformLock } from "./lock.js";
import { checkOutdated, formatOutdated, latestPublishedVersion } from "./outdated.js";

function lock(packages: Record<string, string>): PlatformLock {
  return {
    schemaVersion: 1,
    generatedAt: "2026-12-10T00:00:00.000Z",
    platform: { version: "0.1.0", generator: "create-saintstack-app@0.1.0" },
    template: "app",
    tenancyMode: "multi",
    modules: {},
    packages,
    database: { provider: "postgresql", migrations: [], schemaHash: "a".repeat(64) },
    files: {},
  };
}

describe("outdated", () => {
  it("clasifica el salto con la versión consultada", () => {
    const entries = checkOutdated(lock({ "@saint333/ui": "0.1.2" }), {
      lookup: () => "0.2.0",
    });
    expect(entries).toEqual([
      { name: "@saint333/ui", current: "0.1.2", latest: "0.2.0", risk: "minor" },
    ]);
  });

  it("marca desconocido si el registro no responde", () => {
    const entries = checkOutdated(lock({ "@saint333/ui": "0.1.2" }), { lookup: () => null });
    expect(entries[0]).toMatchObject({ latest: null, risk: "unknown" });
  });

  it("offline no consulta el registro", () => {
    const lookup = vi.fn(() => "0.2.0");
    const entries = checkOutdated(lock({ "@saint333/ui": "0.1.2" }), { offline: true, lookup });
    expect(lookup).not.toHaveBeenCalled();
    expect(entries[0]?.latest).toBeNull();
  });

  it("ordena los paquetes por nombre", () => {
    const entries = checkOutdated(lock({ "@saint333/ui": "0.1.2", "@saint333/layouts": "0.1.2" }), {
      offline: true,
    });
    expect(entries.map((entry) => entry.name)).toEqual(["@saint333/layouts", "@saint333/ui"]);
  });

  it("un lock sin paquetes produce una salida clara", () => {
    expect(formatOutdated([])).toContain("no registra paquetes");
  });

  it("no consulta nombres que no son paquetes válidos", () => {
    expect(latestPublishedVersion("../../etc/passwd")).toBeNull();
    expect(latestPublishedVersion("@scope/")).toBeNull();
  });
});

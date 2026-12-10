import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { GENERATOR_VERSION, PLATFORM_VERSION } from "./version.js";

const cliPackage = JSON.parse(
  readFileSync(fileURLToPath(new URL("../../package.json", import.meta.url)), "utf8"),
) as { version: string };

describe("versiones registradas en platform.lock.json", () => {
  it("coinciden con la versión de tooling/cli/package.json", () => {
    expect(PLATFORM_VERSION).toBe(cliPackage.version);
    expect(GENERATOR_VERSION).toBe(cliPackage.version);
  });
});

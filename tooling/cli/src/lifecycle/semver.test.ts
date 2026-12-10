import { describe, expect, it } from "vitest";
import { classifyUpdate, parseSemver } from "./semver.js";

describe("parseSemver", () => {
  it("lee major.minor.patch e ignora el sufijo de prerelease", () => {
    expect(parseSemver("1.2.3")).toEqual({ major: 1, minor: 2, patch: 3 });
    expect(parseSemver("0.1.2-beta.1")).toEqual({ major: 0, minor: 1, patch: 2 });
    expect(parseSemver("no-es-version")).toBeNull();
  });
});

describe("classifyUpdate", () => {
  it("clasifica patch, minor y major", () => {
    expect(classifyUpdate("0.1.2", "0.1.3")).toBe("patch");
    expect(classifyUpdate("0.1.2", "0.2.0")).toBe("minor");
    expect(classifyUpdate("0.1.2", "1.0.0")).toBe("major");
  });

  it("no marca actualización cuando la versión publicada es igual o anterior", () => {
    expect(classifyUpdate("0.1.2", "0.1.2")).toBe("none");
    expect(classifyUpdate("0.2.0", "0.1.9")).toBe("none");
  });

  it("devuelve unknown si alguna versión no es SemVer", () => {
    expect(classifyUpdate("0.1.2", "latest")).toBe("unknown");
  });
});

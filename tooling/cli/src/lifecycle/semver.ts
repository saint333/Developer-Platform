/**
 * Comparación mínima de versiones SemVer para `outdated` (ADR 036).
 *
 * Solo se comparan `major.minor.patch`: los prereleases se tratan como la misma versión base, que
 * es suficiente para clasificar el riesgo de una actualización. No se añade una dependencia para
 * esto.
 */

export interface Semver {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
}

export type UpdateRisk = "none" | "patch" | "minor" | "major" | "unknown";

export function parseSemver(version: string): Semver | null {
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(version.trim());
  if (!match) {
    return null;
  }
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
  };
}

/** Riesgo de pasar de `current` a `latest`. `unknown` si alguna versión no es SemVer. */
export function classifyUpdate(current: string, latest: string): UpdateRisk {
  const from = parseSemver(current);
  const to = parseSemver(latest);
  if (!from || !to) {
    return "unknown";
  }
  if (to.major !== from.major) {
    return to.major > from.major ? "major" : "none";
  }
  if (to.minor !== from.minor) {
    return to.minor > from.minor ? "minor" : "none";
  }
  if (to.patch !== from.patch) {
    return to.patch > from.patch ? "patch" : "none";
  }
  return "none";
}

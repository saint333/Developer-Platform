/**
 * Comprobación de rangos SemVer suficiente para los manifiestos: exacta, `*`, `^`, `~`, `>=`,
 * `<=`, `>` y `<`. No se añade una dependencia para algo que aquí cabe en treinta líneas.
 */

export interface ParsedVersion {
  major: number;
  minor: number;
  patch: number;
}

export function parseVersion(version: string): ParsedVersion | null {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!match) {
    return null;
  }
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) };
}

function compare(a: ParsedVersion, b: ParsedVersion): number {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  return a.patch - b.patch;
}

function upperBound(range: string, base: ParsedVersion): ParsedVersion | null {
  switch (range[0]) {
    case "^": {
      if (base.major > 0) return { major: base.major + 1, minor: 0, patch: 0 };
      if (base.minor > 0) return { major: 0, minor: base.minor + 1, patch: 0 };
      return { major: 0, minor: 0, patch: base.patch + 1 };
    }
    case "~":
      return { major: base.major, minor: base.minor + 1, patch: 0 };
    default:
      return null;
  }
}

/** `true` si la versión cumple el rango. Los rangos no reconocidos se consideran inválidos. */
export function satisfiesRange(version: string, range: string): boolean {
  const parsed = parseVersion(version);
  if (!parsed) {
    return false;
  }
  const trimmed = range.trim();
  if (trimmed === "*" || trimmed === "") {
    return true;
  }

  const operatorMatch = /^(>=|<=|>|<)?\s*(.+)$/.exec(trimmed);
  if (!operatorMatch) {
    return false;
  }
  const operator = operatorMatch[1] ?? "";
  const rawTarget = operatorMatch[2] ?? "";
  const target = parseVersion(rawTarget.replace(/^[\^~]/, ""));
  if (!target) {
    return false;
  }

  if (operator === ">=") return compare(parsed, target) >= 0;
  if (operator === "<=") return compare(parsed, target) <= 0;
  if (operator === ">") return compare(parsed, target) > 0;
  if (operator === "<") return compare(parsed, target) < 0;

  if (compare(parsed, target) < 0) {
    return false;
  }
  const bound = /^[\^~]/.test(rawTarget) ? upperBound(rawTarget, target) : null;
  return bound === null || compare(parsed, bound) < 0;
}

/** Valida la sintaxis de un rango admitido. */
export function isValidRange(range: string): boolean {
  const trimmed = range.trim();
  if (trimmed === "*" || trimmed === "") {
    return true;
  }
  const match = /^(>=|<=|>|<)?\s*([\^~]?)(\d+\.\d+\.\d+)$/.exec(trimmed);
  return match !== null;
}

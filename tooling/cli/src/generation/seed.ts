import { GenerationError } from "./paths.js";

/**
 * Composición del seed. El listado real de permisos vive en `apps/api/prisma/seed.ts`; el
 * generador conserva esas entradas (con su descripción) y descarta las de módulos que no están
 * en la composición. Si un manifiesto declara un permiso que el seed no conoce, la generación
 * falla: así no aparecen permisos fantasma.
 */

const PERMISSIONS_START = "const PERMISSIONS = [";
const PERMISSION_ENTRY = /\{\s*code:\s*"([^"]+)",\s*description:\s*"([^"]*)"\s*\}/g;

export interface SeedPermission {
  readonly code: string;
  readonly description: string;
  readonly source: string;
}

/** Permisos reales del seed, en su orden. */
export function parseSeedPermissions(seedSource: string): SeedPermission[] {
  const start = seedSource.indexOf(PERMISSIONS_START);
  const end = seedSource.indexOf("\n];", start);
  if (start === -1 || end === -1) {
    throw new GenerationError([
      "No se encontró el array PERMISSIONS en apps/api/prisma/seed.ts (¿cambió el formato?).",
    ]);
  }
  const body = seedSource.slice(start, end);
  const permissions: SeedPermission[] = [];
  for (const match of body.matchAll(PERMISSION_ENTRY)) {
    if (match[1] && match[2] !== undefined) {
      permissions.push({ code: match[1], description: match[2], source: match[0] });
    }
  }
  return permissions;
}

/** Sustituye el array de permisos del seed por los códigos seleccionados. */
export function filterSeedPermissions(seedSource: string, codes: readonly string[]): string {
  const start = seedSource.indexOf(PERMISSIONS_START);
  const end = seedSource.indexOf("\n];", start);
  if (start === -1 || end === -1) {
    throw new GenerationError([
      "No se encontró el array PERMISSIONS en apps/api/prisma/seed.ts (¿cambió el formato?).",
    ]);
  }
  const available = parseSeedPermissions(seedSource);
  const selected = new Set(codes);
  const missing = codes.filter((code) => !available.some((permission) => permission.code === code));
  if (missing.length > 0) {
    throw new GenerationError(
      missing.map((code) => `Permiso declarado en un manifiesto pero ausente del seed: ${code}`),
    );
  }
  const entries = available
    .filter((permission) => selected.has(permission.code))
    .map((permission) => `  ${permission.source},`);
  const body = entries.length > 0 ? `\n${entries.join("\n")}\n` : "";
  return `${seedSource.slice(0, start)}${PERMISSIONS_START}${body}${seedSource.slice(end + 1)}`;
}

import type { CompositionGroup, ModuleManifest, ModulePreset } from "./contract.js";
import { MANIFESTS } from "./manifests/index.js";
import { assertValidManifests } from "./validate.js";

/**
 * Catálogo central de módulos. Se valida al importarse: un manifiesto incoherente rompe el
 * build antes de que el CLI genere nada.
 */
export const CATALOG: readonly ModuleManifest[] = Object.freeze(assertValidManifests(MANIFESTS));

const BY_ID = new Map(CATALOG.map((manifest) => [manifest.id, manifest]));

/** Identificadores en el orden del catálogo. */
export const MODULE_IDS: readonly string[] = CATALOG.map((manifest) => manifest.id);

/**
 * Módulos de la base: el núcleo y los transversales (auditoría, archivos, notificaciones y
 * salud) forman la infraestructura común de cualquier aplicación.
 */
export const CORE_MODULE_IDS: readonly string[] = CATALOG.filter(
  (manifest) => manifest.category === "core" || manifest.category === "cross-cutting",
).map((manifest) => manifest.id);

/**
 * Presets: alias que el CLI expande a módulos reales. `core` conserva la selección por
 * defecto del CLI sin inventar un módulo que no existe en el código.
 */
export const PRESETS: readonly ModulePreset[] = [
  { id: "core", label: "Núcleo", modules: CORE_MODULE_IDS },
];

/**
 * Identidad: `User`, `UserRole`, `Role`, `Permission`, `Session` y `OrganizationMember` se
 * referencian entre sí con claves foráneas obligatorias. No se pueden expresar como
 * dependencias direccionales sin un ciclo, así que entran y salen juntos (ADR 031).
 */
export const IDENTITY_MODULE_IDS: readonly string[] = CATALOG.filter((manifest) =>
  ["auth", "users", "roles", "permissions", "organizations"].includes(manifest.id),
).map((manifest) => manifest.id);

export const COMPOSITION_GROUPS: readonly CompositionGroup[] = [
  {
    id: "identity",
    label: "Identidad",
    modules: IDENTITY_MODULE_IDS,
    trigger: "authentication",
  },
];

export function getModule(id: string): ModuleManifest | undefined {
  return BY_ID.get(id);
}

export function getPreset(id: string): ModulePreset | undefined {
  return PRESETS.find((preset) => preset.id === id);
}

/** Nombres legibles de una lista de módulos, para mensajes y `platform.config.json`. */
export function moduleLabels(ids: readonly string[]): string[] {
  return ids.map((id) => BY_ID.get(id)?.name ?? id);
}

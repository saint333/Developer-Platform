import {
  CATALOG,
  COMPOSITION_GROUPS,
  PRESETS,
  expandPresets,
  resolveComposition,
  type CompositionPlan,
  type TenancyMode,
} from "@saint333/module-catalog";

/**
 * Catálogo de módulos para el CLI. La fuente única es `@saint333/module-catalog` (ADR 028);
 * aquí solo se adapta al formato que usa la generación. No se declara ningún módulo nuevo.
 */

export interface ModuleDefinition {
  readonly id: string;
  readonly label: string;
  readonly requires: readonly string[];
}

/** Módulos reales, en el orden del catálogo. `requires` son las dependencias obligatorias. */
export const MODULES: readonly ModuleDefinition[] = CATALOG.map((manifest) => ({
  id: manifest.id,
  label: manifest.name,
  requires: manifest.dependencies.required.map((dependency) => dependency.id),
}));

export const MODULE_IDS: readonly string[] = MODULES.map((module) => module.id);

/** Alias aceptados además de los identificadores de módulo (por ejemplo, `core`). */
export const PRESET_IDS: readonly string[] = PRESETS.map((preset) => preset.id);

const MODULE_ID_PATTERN = /^[a-z][a-z0-9]*$/;

/** Convierte `--modules=a,b` en una lista sin vacíos ni duplicados. Valida el formato. */
export function parseModuleList(value: string): string[] {
  const ids = value
    .split(",")
    .map((id) => id.trim())
    .filter((id) => id.length > 0);
  for (const id of ids) {
    if (!MODULE_ID_PATTERN.test(id)) {
      throw new Error(
        `Módulo inválido: "${id}". Usa minúsculas sin separadores (por ejemplo, inventory). ` +
          `Válidos: ${[...PRESET_IDS, ...MODULE_IDS].join(", ")}.`,
      );
    }
  }
  return [...new Set(ids)];
}

/**
 * Resuelve presets, grupos de identidad y dependencias obligatorias. El grupo `identity`
 * (ADR 031) se expande en el resolver cuando la composición exige autenticación: sus modelos
 * se referencian entre sí con FKs obligatorias y no caben en dependencias direccionales.
 */
export function planModules(
  selection: readonly string[],
  tenancyMode: TenancyMode = "multi",
): CompositionPlan {
  const { modules } = expandPresets(selection, PRESETS);
  const plan = resolveComposition(CATALOG, modules, tenancyMode, COMPOSITION_GROUPS);
  return { ...plan, selection: [...new Set(selection)] };
}

/** Como `planModules`, pero lanza si la selección no es válida (lo usa la generación). */
export function resolveModules(selection: readonly string[], tenancyMode: TenancyMode = "multi"): string[] {
  const plan = planModules(selection, tenancyMode);
  if (plan.errors.length > 0) {
    throw new Error(plan.errors.join("\n"));
  }
  return [...plan.order];
}

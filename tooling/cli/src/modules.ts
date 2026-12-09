import {
  CATALOG,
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
      throw new Error(`Módulo inválido: "${id}". Usa minúsculas sin separadores (por ejemplo, inventory).`);
    }
  }
  return [...new Set(ids)];
}

/**
 * Resuelve presets y dependencias obligatorias y devuelve el plan con los módulos en orden de
 * composición. Los errores se devuelven en el plan para que el CLI pueda mostrarlos todos.
 *
 * Regla de aplicación (FASE 4): todo módulo que exige autenticación necesita el módulo `auth`
 * (registra la estrategia JWT que usan sus guards) y `auth` arrastra `organizations` y `audit`.
 * Se añade al conjunto antes de resolver y se explica en `added`; no se declara como dependencia
 * de cada manifiesto para no crear un ciclo `audit → auth → audit`.
 */
export function planModules(
  selection: readonly string[],
  tenancyMode: TenancyMode = "multi",
): CompositionPlan {
  const { modules } = expandPresets(selection, PRESETS);
  const authenticated = modules.filter(
    (id) => CATALOG.find((manifest) => manifest.id === id)?.security.authentication === "required",
  );
  const needsAuth = authenticated.length > 0 && !modules.includes("auth");
  const resolved = needsAuth ? [...modules, "auth"] : modules;
  const plan = resolveComposition(CATALOG, resolved, tenancyMode);
  if (!needsAuth) {
    return plan;
  }
  return {
    ...plan,
    requested: modules,
    added: [...plan.added, { id: "auth", requiredBy: [...authenticated] }].sort(
      (left, right) => MODULE_IDS.indexOf(left.id) - MODULE_IDS.indexOf(right.id),
    ),
    warnings: [
      ...plan.warnings,
      `Se añadió auth: ${authenticated.join(", ")} exigen autenticación (y auth requiere audit y organizations).`,
    ],
  };
}

/** Como `planModules`, pero lanza si la selección no es válida (lo usa la generación). */
export function resolveModules(selection: readonly string[], tenancyMode: TenancyMode = "multi"): string[] {
  const plan = planModules(selection, tenancyMode);
  if (plan.errors.length > 0) {
    throw new Error(plan.errors.join("\n"));
  }
  return [...plan.order];
}

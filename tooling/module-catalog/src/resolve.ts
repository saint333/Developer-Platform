import type { CompositionGroup, ModuleManifest, ModulePreset, TenancyMode } from "./contract.js";
import { validateManifests } from "./validate.js";
import { isValidRange, satisfiesRange } from "./version.js";

/** Módulo que entra en la composición porque otro lo exige. */
export interface AddedModule {
  id: string;
  requiredBy: readonly string[];
}

export interface CompositionPlan {
  /** Selección original (presets incluidos), sin duplicados y en el orden recibido. */
  selection: readonly string[];
  /** Selección pedida con los presets ya expandidos, sin duplicados. */
  requested: readonly string[];
  /** Módulos del catálogo que forman la composición, en el orden del catálogo. */
  resolved: readonly string[];
  /** Dependencias obligatorias añadidas automáticamente. */
  added: readonly AddedModule[];
  /** Orden de composición: cada módulo después de sus dependencias. */
  order: readonly string[];
  warnings: readonly string[];
  errors: readonly string[];
}

export interface PresetExpansion {
  modules: string[];
  presets: string[];
}

/** Sustituye presets por sus módulos manteniendo el orden recibido y sin duplicados. */
export function expandPresets(
  selection: readonly string[],
  presets: readonly ModulePreset[],
): PresetExpansion {
  const byId = new Map(presets.map((preset) => [preset.id, preset]));
  const modules: string[] = [];
  const used: string[] = [];
  for (const token of selection) {
    const preset = byId.get(token);
    if (preset) {
      used.push(preset.id);
      for (const moduleId of preset.modules) {
        modules.push(moduleId);
      }
    } else {
      modules.push(token);
    }
  }
  return { modules: [...new Set(modules)], presets: [...new Set(used)] };
}

function topologicalOrder(
  manifests: readonly ModuleManifest[],
  closure: ReadonlySet<string>,
): string[] {
  const index = new Map(manifests.map((manifest, position) => [manifest.id, position]));
  const byId = new Map(manifests.map((manifest) => [manifest.id, manifest]));
  const pending = new Map<string, number>();
  const dependents = new Map<string, string[]>();

  for (const id of closure) {
    const required = (byId.get(id)?.dependencies.required ?? []).filter((dep) =>
      closure.has(dep.id),
    );
    pending.set(id, required.length);
    for (const dependency of required) {
      dependents.set(dependency.id, [...(dependents.get(dependency.id) ?? []), id]);
    }
  }

  const ready = [...closure]
    .filter((id) => (pending.get(id) ?? 0) === 0)
    .sort((a, b) => (index.get(a) ?? 0) - (index.get(b) ?? 0));
  const order: string[] = [];

  while (ready.length > 0) {
    const id = ready.shift() as string;
    order.push(id);
    for (const dependent of dependents.get(id) ?? []) {
      const remaining = (pending.get(dependent) ?? 0) - 1;
      pending.set(dependent, remaining);
      if (remaining === 0) {
        ready.push(dependent);
        ready.sort((a, b) => (index.get(a) ?? 0) - (index.get(b) ?? 0));
      }
    }
  }

  return order;
}

/**
 * Resuelve una selección de módulos contra el catálogo:
 * valida identificadores, añade dependencias obligatorias y transitivas, comprueba versiones
 * e incompatibilidades y devuelve el orden de composición. Es determinista: ante la misma
 * entrada y el mismo catálogo produce siempre el mismo plan.
 */
export function resolveComposition(
  manifests: readonly ModuleManifest[],
  selection: readonly string[],
  tenancyMode: TenancyMode = "multi",
  groups: readonly CompositionGroup[] = [],
): CompositionPlan {
  const original = [...new Set(selection)];
  const requested = original;
  const errors: string[] = [];
  const warnings: string[] = [];

  const catalogIssues = validateManifests(manifests);
  if (catalogIssues.length > 0) {
    return {
      selection: original,
      requested,
      resolved: [],
      added: [],
      order: [],
      warnings,
      errors: catalogIssues.map((issue) => issue.message),
    };
  }

  const byId = new Map(manifests.map((manifest) => [manifest.id, manifest]));
  const available = manifests.map((manifest) => manifest.id);

  const closure = new Set<string>();
  const addedBy = new Map<string, Set<string>>();
  const queue: string[] = [];

  for (const id of requested) {
    if (!byId.has(id)) {
      errors.push(`Módulo desconocido: "${id}". Disponibles: ${available.join(", ")}.`);
      continue;
    }
    closure.add(id);
    queue.push(id);
  }

  // Los grupos se expanden antes de recorrer dependencias: los modelos de identidad se
  // referencian entre sí, así que no basta con la clausura direccional de cada módulo.
  for (const group of groups) {
    if (group.trigger !== "authentication") continue;
    const trigger = manifests.find(
      (manifest) =>
        closure.has(manifest.id) && manifest.security.authentication === "required",
    );
    if (!trigger) continue;
    for (const memberId of group.modules) {
      if (!byId.has(memberId)) {
        errors.push(`El grupo "${group.id}" incluye "${memberId}", que no existe en el catálogo.`);
        continue;
      }
      if (closure.has(memberId)) continue;
      closure.add(memberId);
      queue.push(memberId);
      const owners = addedBy.get(memberId) ?? new Set<string>();
      owners.add(trigger.id);
      addedBy.set(memberId, owners);
    }
  }

  while (queue.length > 0) {
    const id = queue.shift() as string;
    const manifest = byId.get(id);
    if (!manifest) continue;
    for (const dependency of manifest.dependencies.required) {
      const target = byId.get(dependency.id);
      if (!target) {
        errors.push(`"${id}" depende de "${dependency.id}", que no existe en el catálogo.`);
        continue;
      }
      if (!isValidRange(dependency.version)) {
        errors.push(
          `Rango de versión inválido en "${id}" → "${dependency.id}": "${dependency.version}".`,
        );
      } else if (!satisfiesRange(target.version, dependency.version)) {
        errors.push(
          `"${id}" requiere "${dependency.id}" ${dependency.version} y el catálogo tiene ${target.version}.`,
        );
      }
      const owners = addedBy.get(dependency.id) ?? new Set<string>();
      if (!closure.has(dependency.id)) {
        owners.add(id);
      } else if (!requested.includes(dependency.id)) {
        owners.add(id);
      }
      addedBy.set(dependency.id, owners);
      if (!closure.has(dependency.id)) {
        closure.add(dependency.id);
        queue.push(dependency.id);
      }
    }

    for (const optional of manifest.dependencies.optional) {
      if (requested.includes(optional.id)) {
        warnings.push(
          `"${id}" declara "${optional.id}" como dependencia opcional y está incluido.`,
        );
      }
    }
  }

  const incompatiblePairs = new Set<string>();
  for (const id of closure) {
    const manifest = byId.get(id);
    if (!manifest) continue;
    for (const incompatible of manifest.dependencies.incompatibleWith) {
      if (!closure.has(incompatible.id)) continue;
      const pair = [id, incompatible.id].sort().join("|");
      if (incompatiblePairs.has(pair)) continue;
      incompatiblePairs.add(pair);
      errors.push(`"${id}" es incompatible con "${incompatible.id}": ${incompatible.reason}`);
    }
  }

  const catalogOrder = manifests.map((manifest) => manifest.id);
  const position = new Map(catalogOrder.map((id, index) => [id, index]));
  const resolved = catalogOrder.filter((id) => closure.has(id));
  const added: AddedModule[] = catalogOrder
    .filter((id) => !requested.includes(id) && closure.has(id))
    .map((id) => ({
      id,
      requiredBy: [...(addedBy.get(id) ?? [])].sort(
        (a, b) => (position.get(a) ?? 0) - (position.get(b) ?? 0),
      ),
    }));

  for (const id of closure) {
    const manifest = byId.get(id);
    if (manifest && !manifest.security.tenancyModes.includes(tenancyMode)) {
      errors.push(`El módulo "${id}" no admite el modo de tenancy "${tenancyMode}".`);
    }
  }

  if (errors.length > 0) {
    return { selection: original, requested, resolved: [], added, order: [], warnings, errors };
  }

  const order = topologicalOrder(manifests, closure);
  if (order.length !== closure.size) {
    const missing = [...closure].filter((id) => !order.includes(id));
    errors.push(`Ciclo de dependencias entre: ${missing.join(", ")}.`);
    return { selection: original, requested, resolved: [], added, order: [], warnings, errors };
  }

  return { selection: original, requested, resolved, added, order, warnings, errors };
}

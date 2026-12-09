import { moduleManifestSchema, type ModuleDependency, type ModuleManifest } from "./contract.js";
import { isValidRange, satisfiesRange } from "./version.js";

export type IssueCode =
  | "schema"
  | "duplicate"
  | "unknown-module"
  | "self-dependency"
  | "cycle"
  | "incompatible"
  | "version"
  | "tenancy"
  | "model"
  | "relation"
  | "artifact";

export interface ValidationIssue {
  code: IssueCode;
  module?: string;
  message: string;
}

/** Error con todos los problemas encontrados, para que el CLI los muestre de una vez. */
export class ModuleContractError extends Error {
  readonly issues: readonly ValidationIssue[];

  constructor(issues: readonly ValidationIssue[]) {
    super(issues.map((issue) => issue.message).join("\n"));
    this.name = "ModuleContractError";
    this.issues = issues;
  }
}

function dependencyEdges(manifest: ModuleManifest): ModuleDependency[] {
  return [...manifest.dependencies.required, ...manifest.dependencies.optional];
}

function findCycle(manifests: ReadonlyMap<string, ModuleManifest>): string[] | null {
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const stack: string[] = [];

  const visit = (id: string): string[] | null => {
    if (visiting.has(id)) {
      const start = stack.indexOf(id);
      return [...stack.slice(start), id];
    }
    if (visited.has(id)) {
      return null;
    }
    visiting.add(id);
    stack.push(id);
    for (const dependency of manifests.get(id)?.dependencies.required ?? []) {
      const cycle = manifests.has(dependency.id) ? visit(dependency.id) : null;
      if (cycle) {
        return cycle;
      }
    }
    stack.pop();
    visiting.delete(id);
    visited.add(id);
    return null;
  };

  for (const id of manifests.keys()) {
    const cycle = visit(id);
    if (cycle) {
      return cycle;
    }
  }
  return null;
}

/**
 * Valida una lista de manifiestos:
 * esquema, identificadores duplicados, dependencias inexistentes o propias, ciclos,
 * incompatibilidades, rangos de versión y la regla de tenancy de los módulos de negocio.
 */
export function validateManifests(inputs: readonly unknown[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const manifests = new Map<string, ModuleManifest>();

  for (const input of inputs) {
    const parsed = moduleManifestSchema.safeParse(input);
    if (!parsed.success) {
      const declaredId = (input as { id?: unknown }).id;
      for (const error of parsed.error.issues) {
        issues.push({
          code: "schema",
          module: typeof declaredId === "string" ? declaredId : undefined,
          message: `Manifiesto inválido en ${error.path.join(".") || "(raíz)"}: ${error.message}`,
        });
      }
      continue;
    }
    const manifest = parsed.data;
    if (manifests.has(manifest.id)) {
      issues.push({
        code: "duplicate",
        module: manifest.id,
        message: `Módulo duplicado: "${manifest.id}" está definido más de una vez.`,
      });
      continue;
    }
    manifests.set(manifest.id, manifest);
  }

  for (const manifest of manifests.values()) {
    const dependencies = dependencyEdges(manifest);
    for (const dependency of dependencies) {
      if (dependency.id === manifest.id) {
        issues.push({
          code: "self-dependency",
          module: manifest.id,
          message: `"${manifest.id}" no puede depender de sí mismo.`,
        });
      } else if (!manifests.has(dependency.id)) {
        issues.push({
          code: "unknown-module",
          module: manifest.id,
          message: `"${manifest.id}" depende de "${dependency.id}", que no existe en el catálogo.`,
        });
      } else if (!isValidRange(dependency.version)) {
        issues.push({
          code: "version",
          module: manifest.id,
          message: `Rango de versión inválido en "${manifest.id}" → "${dependency.id}": "${dependency.version}".`,
        });
      } else {
        const target = manifests.get(dependency.id);
        if (target && !satisfiesRange(target.version, dependency.version)) {
          issues.push({
            code: "version",
            module: manifest.id,
            message: `"${manifest.id}" requiere "${dependency.id}" ${dependency.version} y el catálogo tiene ${target.version}.`,
          });
        }
      }
    }

    for (const incompatible of manifest.dependencies.incompatibleWith) {
      if (incompatible.id === manifest.id) {
        issues.push({
          code: "self-dependency",
          module: manifest.id,
          message: `"${manifest.id}" no puede ser incompatible consigo mismo.`,
        });
        continue;
      }
      if (!manifests.has(incompatible.id)) {
        issues.push({
          code: "unknown-module",
          module: manifest.id,
          message: `"${manifest.id}" declara incompatibilidad con "${incompatible.id}", que no existe.`,
        });
      }
    }
  }

  const cycle = findCycle(manifests);
  if (cycle) {
    issues.push({
      code: "cycle",
      module: cycle[0],
      message: `Ciclo de dependencias: ${cycle.join(" → ")}.`,
    });
  }

  for (const manifest of manifests.values()) {
    if (manifest.category === "business") {
      if (manifest.security.organizationContext !== "required") {
        issues.push({
          code: "tenancy",
          module: manifest.id,
          message: `El módulo de negocio "${manifest.id}" debe exigir contexto de organización (ADR 026).`,
        });
      }
      if (manifest.security.isolation !== "organization") {
        issues.push({
          code: "tenancy",
          module: manifest.id,
          message: `El módulo de negocio "${manifest.id}" debe aislarse por organización (ADR 026).`,
        });
      }
      if (manifest.security.authentication !== "required") {
        issues.push({
          code: "tenancy",
          module: manifest.id,
          message: `El módulo de negocio "${manifest.id}" debe exigir autenticación.`,
        });
      }
    }
  }

  return issues;
}

/** Valida y devuelve los manifiestos normalizados; lanza `ModuleContractError` si hay fallos. */
export function assertValidManifests(inputs: readonly unknown[]): ModuleManifest[] {
  const issues = validateManifests(inputs);
  if (issues.length > 0) {
    throw new ModuleContractError(issues);
  }
  return inputs.map((input) => moduleManifestSchema.parse(input));
}

import type { CompositionGroup, ModuleManifest } from "./contract.js";
import type { IssueCode, ValidationIssue } from "./validate.js";

/**
 * Verificación estática de manifiestos contra el repositorio. No ejecuta la aplicación:
 * comprueba que los nombres declarados existen en los archivos del módulo, que los modelos
 * existen en Prisma y que las relaciones declaradas son reales. Se usa en las pruebas del
 * catálogo y antes de componer una aplicación, para que un renombrado no pase inadvertido.
 */

interface ParsedModel {
  readonly name: string;
  readonly related: ReadonlySet<string>;
  readonly requiredForeignKeys: readonly { field: string; target: string }[];
}

interface ParsedSchema {
  readonly models: ReadonlyMap<string, ParsedModel>;
}

function parseSchema(source: string): ParsedSchema {
  const models = new Map<string, ParsedModel>();
  const lines = source.split(/\r?\n/);
  let current: string | null = null;
  let related = new Set<string>();
  const required: { field: string; target: string }[] = [];
  const modelNames = new Set<string>();

  for (const line of lines) {
    const start = /^\s*model\s+([A-Za-z_]\w*)\s*\{/.exec(line);
    if (start?.[1]) {
      current = start[1];
      modelNames.add(current);
      related = new Set();
      required.length = 0;
      continue;
    }
    if (!current) {
      continue;
    }
    if (/^\s*\}/.test(line)) {
      models.set(current, { name: current, related, requiredForeignKeys: [...required] });
      current = null;
      continue;
    }
    const field = /^\s+([A-Za-z_]\w*)\s+([A-Za-z_]\w*)(\[\])?(\?)?\s*(.*)$/.exec(line);
    if (!field?.[1] || !field[2]) {
      continue;
    }
    const [, name, type, isList, isOptional, rest = ""] = field;
    if (/^[A-Z]/.test(type) && !["String", "Boolean", "Int", "BigInt", "Float", "Decimal", "DateTime", "Json", "Bytes"].includes(type)) {
      related.add(type);
    }
    if (rest.includes("@relation(") && rest.includes("fields:") && !isOptional && !isList) {
      required.push({ field: name, target: type });
    }
  }

  // Solo cuentan como relación los tipos que son modelos del propio esquema.
  const normalized = new Map<string, ParsedModel>();
  for (const model of models.values()) {
    normalized.set(model.name, {
      name: model.name,
      related: new Set([...model.related].filter((target) => modelNames.has(target))),
      requiredForeignKeys: model.requiredForeignKeys.filter((fk) => modelNames.has(fk.target)),
    });
  }
  return { models: normalized };
}

function declarationPattern(name: string): RegExp {
  return new RegExp(
    String.raw`\b(?:export\s+)?(?:default\s+)?(?:declare\s+)?(?:abstract\s+)?(?:class|interface|type|enum|const|function)\s+${name}\b`,
  );
}

function containsName(files: readonly string[], name: string, readFile: (path: string) => string): boolean {
  const pattern = declarationPattern(name);
  return files.some((file) => pattern.test(readFile(file)));
}

export interface VerifyOptions {
  /** Raíz lógica para resolver los archivos declarados (el repositorio de la plataforma). */
  readonly readFile: (path: string) => string;
  /** Contenido completo de `schema.prisma`. */
  readonly schema: string;
  readonly groups?: readonly CompositionGroup[];
}

function identityModelsAllowed(
  manifest: ModuleManifest,
  all: ReadonlyMap<string, ModuleManifest>,
  groups: readonly CompositionGroup[],
): Set<string> {
  const allowed = new Set<string>();
  const queue = [manifest.id];
  const visited = new Set<string>();
  while (queue.length > 0) {
    const id = queue.shift() as string;
    if (visited.has(id)) continue;
    visited.add(id);
    const current = all.get(id);
    if (!current) continue;
    for (const model of current.database.models) {
      allowed.add(model);
    }
    for (const dependency of current.dependencies.required) {
      queue.push(dependency.id);
    }
  }
  const requiresAuth =
    manifest.security.authentication === "required" || manifest.id === "auth";
  if (requiresAuth) {
    for (const group of groups) {
      if (group.trigger === "authentication") {
        for (const id of group.modules) {
          for (const model of all.get(id)?.database.models ?? []) {
            allowed.add(model);
          }
        }
      }
    }
  }
  return allowed;
}

/** Comprueba nombres declarados, modelos y relaciones de una lista de manifiestos. */
export function verifyManifests(
  manifests: readonly ModuleManifest[],
  options: VerifyOptions,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const all = new Map(manifests.map((manifest) => [manifest.id, manifest]));
  const schema = parseSchema(options.schema);
  const groups = options.groups ?? [];

  const push = (code: IssueCode, module: string, message: string): void => {
    issues.push({ code, module, message });
  };

  for (const manifest of manifests) {
    for (const modelName of manifest.database.models) {
      const model = schema.models.get(modelName);
      if (!model) {
        push("model", manifest.id, `Módulo ${manifest.id}: el modelo ${modelName} no existe en schema.prisma.`);
        continue;
      }
      const allowed = identityModelsAllowed(manifest, all, groups);
      for (const fk of model.requiredForeignKeys) {
        if (!allowed.has(fk.target)) {
          push(
            "model",
            manifest.id,
            `Módulo ${manifest.id}: ${modelName}.${fk.field} exige ${fk.target}, que no aporta el módulo ni su cierre de dependencias.`,
          );
        }
      }
    }

    for (const relation of manifest.database.relations) {
      const [from, to] = relation.split("→").map((part) => part.trim());
      if (!from || !to) {
        push("relation", manifest.id, `Módulo ${manifest.id}: relación inválida "${relation}" (formato A → B).`);
        continue;
      }
      if (!schema.models.has(from) || !schema.models.has(to)) {
        push(
          "relation",
          manifest.id,
          `Módulo ${manifest.id}: la relación ${relation} usa un modelo ausente de schema.prisma.`,
        );
        continue;
      }
      const exists =
        schema.models.get(from)?.related.has(to) || schema.models.get(to)?.related.has(from);
      if (!exists) {
        push("relation", manifest.id, `Módulo ${manifest.id}: schema.prisma no declara la relación ${relation}.`);
      }
    }

    const backendNames = [
      ...manifest.backend.controllers,
      ...manifest.backend.services,
      ...manifest.backend.providers,
      ...manifest.backend.guards,
      ...manifest.backend.interceptors,
      ...manifest.backend.useCases,
      ...manifest.backend.repositories,
      ...manifest.backend.dtos,
    ];
    for (const name of backendNames) {
      if (!containsName(manifest.backend.files, name, options.readFile)) {
        push(
          "artifact",
          manifest.id,
          `Módulo ${manifest.id}: "${name}" está declarado en backend pero no aparece en sus archivos.`,
        );
      }
    }

    const frontendFiles = [
      ...manifest.frontend.files,
      ...manifest.frontend.shared,
      ...manifest.frontend.routes.map((route) => route.page),
    ];
    for (const name of [...manifest.frontend.components, ...manifest.frontend.hooks]) {
      if (!containsName(frontendFiles, name, options.readFile)) {
        push(
          "artifact",
          manifest.id,
          `Módulo ${manifest.id}: "${name}" está declarado en frontend pero no aparece en sus archivos.`,
        );
      }
    }
  }

  return issues;
}

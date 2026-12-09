import { z } from "zod";

/**
 * Contrato estándar de módulo (ADR 028).
 *
 * Describe los artefactos y requisitos de un módulo para que el CLI y las herramientas de
 * composición puedan razonar sobre él. No contiene lógica de negocio ni código ejecutable:
 * solo rutas, nombres y requisitos verificables contra el repositorio.
 */

const identifier = z
  .string()
  .regex(/^[a-z][a-z0-9]*$/, "El identificador debe usar minúsculas sin separadores.");

const semver = z.string().regex(/^\d+\.\d+\.\d+$/, "La versión debe ser MAJOR.MINOR.PATCH.");

const routePath = z.string().startsWith("/", 'La ruta debe empezar por "/".');

const artifactPath = z.string().min(1);

/** Dependencia declarada con su rango de versión (SemVer simplificado: `*`, `^`, `~`, `>=`). */
export const moduleDependencySchema = z
  .object({
    id: identifier,
    version: z.string().min(1).default("*"),
  })
  .strict();

export const backendContractSchema = z
  .object({
    /** Nombre de la clase `@Module` de NestJS. */
    nestModule: z.string().optional(),
    /**
     * Archivos exactos que el generador copia (Fase 4). Rutas relativas a la raíz del
     * repositorio; no se admiten directorios: cada archivo se verifica antes de generar.
     */
    files: z.array(artifactPath).default([]),
    controllers: z.array(z.string()).default([]),
    services: z.array(z.string()).default([]),
    providers: z.array(z.string()).default([]),
    useCases: z.array(z.string()).default([]),
    repositories: z.array(z.string()).default([]),
    dtos: z.array(z.string()).default([]),
    guards: z.array(z.string()).default([]),
    interceptors: z.array(z.string()).default([]),
  })
  .strict()
  .prefault({});

export const frontendContractSchema = z
  .object({
    routes: z.array(z.object({ path: routePath, page: artifactPath }).strict()).default([]),
    /** Archivos exclusivos del módulo (componentes, hooks, formularios y sus pruebas). */
    files: z.array(artifactPath).default([]),
    /**
     * Archivos que el módulo comparte con otros módulos (por ejemplo, una `api.ts` de feature).
     * Se copian una sola vez cuando al menos un módulo seleccionado los declara.
     */
    shared: z.array(artifactPath).default([]),
    components: z.array(z.string()).default([]),
    hooks: z.array(z.string()).default([]),
    services: z.array(z.string()).default([]),
    /** Entradas de menú que aporta el módulo y el shell donde se muestran. */
    navigation: z
      .array(
        z
          .object({
            label: z.string().min(1),
            href: routePath,
            shell: z.string().min(1),
            /** Icono de `lucide-react` para el menú generado. */
            icon: z.string().min(1).optional(),
          })
          .strict(),
      )
      .default([]),
  })
  .strict()
  .prefault({});

export const databaseContractSchema = z
  .object({
    models: z.array(z.string()).default([]),
    relations: z.array(z.string()).default([]),
    migrations: z.array(z.string()).default([]),
    indexes: z.array(z.string()).default([]),
    constraints: z.array(z.string()).default([]),
    seeds: z.array(z.string()).default([]),
  })
  .strict()
  .prefault({});

export const securityContractSchema = z
  .object({
    permissions: z
      .array(
        z
          .string()
          .regex(
            /^[a-z][a-z0-9]*\.[a-z][a-z0-9_]*$/,
            "El permiso debe tener el formato recurso.acción.",
          ),
      )
      .default([]),
    /** Roles sugeridos; los roles reales se configuran en datos (AGENTS §11). */
    roles: z.array(z.string()).default([]),
    policies: z.array(z.string()).default([]),
    protectedResources: z.array(z.string()).default([]),
    authentication: z.enum(["required", "optional", "none"]),
    /** `required` en módulos de negocio; nunca implícito (ADR 026). */
    organizationContext: z.enum(["required", "optional", "not-applicable"]),
    isolation: z.enum(["organization", "user", "none"]),
    /** Modos de despliegue compatibles, declarados explícitamente por módulo (ADR 026). */
    tenancyModes: z.array(z.enum(["single", "multi"])).min(1),
  })
  .strict();

export const configurationContractSchema = z
  .object({
    envVars: z
      .array(
        z
          .object({
            name: z
              .string()
              .regex(/^[A-Z][A-Z0-9_]*$/, "El nombre debe ser una constante de entorno."),
            required: z.boolean(),
            description: z.string().min(1),
          })
          .strict(),
      )
      .default([]),
    options: z
      .array(z.object({ name: z.string().min(1), description: z.string().min(1) }).strict())
      .default([]),
  })
  .strict()
  .prefault({});

export const qualityContractSchema = z
  .object({
    unitTests: z.array(artifactPath).default([]),
    integrationTests: z.array(artifactPath).default([]),
    /** Pruebas que solo se copian cuando todos sus módulos requeridos forman parte de la app. */
    conditionalIntegrationTests: z
      .array(
        z.object({ file: artifactPath, requiresModules: z.array(identifier).min(1) }).strict(),
      )
      .default([]),
    e2eTests: z.array(artifactPath).default([]),
    docs: z.array(artifactPath).default([]),
  })
  .strict()
  .prefault({});

export const moduleManifestSchema = z
  .object({
    id: identifier,
    name: z.string().min(1),
    description: z.string().min(10),
    version: semver,
    category: z.enum(["core", "business", "cross-cutting"]),
    status: z.enum(["stable", "beta", "planned", "deprecated"]),
    dependencies: z
      .object({
        required: z.array(moduleDependencySchema).default([]),
        optional: z.array(moduleDependencySchema).default([]),
        incompatibleWith: z
          .array(z.object({ id: identifier, reason: z.string().min(1) }).strict())
          .default([]),
      })
      .strict()
      .prefault({}),
    backend: backendContractSchema,
    frontend: frontendContractSchema,
    database: databaseContractSchema,
    security: securityContractSchema,
    configuration: configurationContractSchema,
    quality: qualityContractSchema,
  })
  .strict();

/** Manifiesto tal como se escribe; los arrays omitidos se completan en la validación. */
export type ModuleManifestInput = z.input<typeof moduleManifestSchema>;
/** Manifiesto ya validado, con todos los campos presentes. */
export type ModuleManifest = z.output<typeof moduleManifestSchema>;

export type TenancyMode = "single" | "multi";

export interface ModuleDependency {
  id: string;
  version: string;
}

/** Preset de composición: un alias que se expande a módulos reales antes de resolver. */
export interface ModulePreset {
  id: string;
  label: string;
  modules: readonly string[];
}

/**
 * Grupo de composición: módulos que deben entrar juntos porque sus modelos se referencian
 * mutuamente. `authentication` lo expande cuando algún módulo de la composición exige
 * autenticación (ADR 031).
 */
export interface CompositionGroup {
  id: string;
  label: string;
  modules: readonly string[];
  trigger: "authentication";
}

/** Ayuda de tipado para escribir manifiestos sin repetir tipos. */
export function defineModule(manifest: ModuleManifestInput): ModuleManifestInput {
  return manifest;
}

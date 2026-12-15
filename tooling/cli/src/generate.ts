import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  CATALOG,
  COMPOSITION_GROUPS,
  PLATFORM_CONFIGURATION_FILES,
  PLATFORM_SHARED_FILES,
  PLATFORM_TEMPLATE_FILES,
  buildPlatformConfig,
  getModule,
  moduleLabels,
  verifyManifests,
  type CompositionPlan,
  type ModuleManifest,
  type TenancyMode,
} from "@saint333/module-catalog";
import { planModules } from "./modules.js";
import { nestModuleImportPath, transformAppModule } from "./generation/app-module.js";
import {
  PUBLISHED_VERSIONS,
  buildApiDockerfile,
  buildAppCi,
  buildDockerCompose,
  buildDockerIgnore,
  buildEnvExample,
  buildProductionCompose,
  buildWebDockerfile,
  buildReadme,
  transformApiPackage,
  transformWebPackage,
} from "./generation/config-files.js";
import { FileSet } from "./generation/files.js";
import { composeMigrations, type ComposedMigration } from "./generation/migrations.js";
import { transformPrismaService } from "./generation/prisma-service.js";
import { RLS_MIGRATION_SOURCE, composeRlsMigrations } from "./generation/rls.js";
import { GenerationError, findPlatformRoot, normalizeRelativePath } from "./generation/paths.js";
import { composePrismaSchema, parsePrismaSchema } from "./generation/schema.js";
import { LOCK_FILE, buildLock, serializeLock } from "./lifecycle/lock.js";
export { PUBLISHED_VERSIONS } from "./generation/config-files.js";
import { filterSeedPermissions, parseSeedPermissions } from "./generation/seed.js";
import { validateGeneratedProject } from "./generation/validate-generated.js";
import {
  buildAppShellFile,
  buildHomePage,
  buildNavigationFile,
  transformRootLayout,
  validateNavigation,
  type NavigationEntry,
} from "./generation/web.js";

/**
 * Motor de generación de FASE 4 (ADR 029).
 *
 * Flujo: plan de composición → selección de archivos declarados → adaptaciones (Prisma,
 * migraciones, seed, AppModule, layout) → archivos generados (env, README, navegación) →
 * validación estructural → escritura atómica. Nada se escribe si la validación falla.
 */

export const CONFIG_FILE = "platform.config.json";

const PROJECT_NAME_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

/** Modelos que el seed real necesita para crear el administrador inicial. */
const SEED_IDENTITY_MODELS = [
  "User",
  "Role",
  "RolePermission",
  "Permission",
  "Organization",
  "OrganizationMember",
  "UserRole",
] as const;

/** Nombres reservados por Windows: crear un directorio con ellos falla o engaña al sistema. */
const RESERVED_PROJECT_NAMES = new Set([
  "con",
  "prn",
  "aux",
  "nul",
  ...Array.from({ length: 9 }, (_, index) => `com${String(index + 1)}`),
  ...Array.from({ length: 9 }, (_, index) => `lpt${String(index + 1)}`),
]);

/**
 * Valida el nombre de proyecto: minúsculas, números y guiones; sin espacios, rutas ni nombres
 * reservados del sistema operativo.
 */
export function validateProjectName(name: string): string | null {
  if (name.length === 0 || name.length > 214) {
    return "El nombre debe tener entre 1 y 214 caracteres.";
  }
  if (!PROJECT_NAME_PATTERN.test(name)) {
    return "El nombre solo puede contener minúsculas, números y guiones, y empezar por una letra o número.";
  }
  if (RESERVED_PROJECT_NAMES.has(name)) {
    return `El nombre "${name}" está reservado por el sistema operativo. Elige otro.`;
  }
  return null;
}

export interface GenerateOptions {
  /** Directorio destino del proyecto. No puede existir con contenido. */
  readonly targetDir: string;
  readonly projectName: string;
  readonly modules?: readonly string[];
  readonly tenancyMode?: TenancyMode;
  readonly templateName?: string;
  /** Raíz del repositorio de la plataforma; se detecta sola desde el CLI. */
  readonly repoRoot?: string;
  /** Raíz de plantillas; por defecto `<repo>/tooling/templates`. */
  readonly templatesRoot?: string;
}

export interface GenerationFile {
  readonly path: string;
  readonly origin: string;
}

export interface GenerationPreview {
  readonly projectName: string;
  readonly tenancyMode: TenancyMode;
  readonly templateName: string;
  readonly plan: CompositionPlan;
  readonly manifests: readonly ModuleManifest[];
  readonly files: readonly GenerationFile[];
  readonly warnings: readonly string[];
  readonly models: readonly string[];
  readonly tables: readonly string[];
  readonly migrations: readonly ComposedMigration[];
}

export interface GenerationResult extends GenerationPreview {
  readonly projectDir: string;
}

function defaultRepoRoot(): string {
  return findPlatformRoot(dirname(fileURLToPath(import.meta.url)));
}

/**
 * Orden global de módulos: cada dependencia antes que sus dependientes. Es la referencia para
 * atribuir una sentencia que toca tablas de varios módulos al módulo dependiente (ADR 037).
 */
function globalModuleOrder(): string[] {
  const dependencies = new Map(
    CATALOG.map((manifest) => [
      manifest.id,
      manifest.dependencies.required.map((dependency) => dependency.id),
    ]),
  );
  const order: string[] = [];
  const done = new Set<string>();
  const visiting = new Set<string>();
  const visit = (id: string): void => {
    if (done.has(id)) {
      return;
    }
    if (visiting.has(id)) {
      throw new GenerationError([`Dependencia circular entre módulos en ${id}.`]);
    }
    visiting.add(id);
    for (const dependency of dependencies.get(id) ?? []) {
      visit(dependency);
    }
    visiting.delete(id);
    done.add(id);
    order.push(id);
  };
  for (const manifest of CATALOG) {
    visit(manifest.id);
  }
  return order;
}

/** npm ignora `.gitignore` y `.npmrc`; el paquete los guarda como `_gitignore` y `_npmrc`. */
function templateName(path: string): string {
  return path
    .replace(/(^|\/)_gitignore$/, "$1.gitignore")
    .replace(/(^|\/)_npmrc$/, "$1.npmrc");
}

function listTemplateFiles(dir: string, base = dir): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listTemplateFiles(full, base));
    } else {
      out.push(templateName(normalizeRelativePath(relative(base, full))));
    }
  }
  return out.sort();
}

function unknownTemplateFiles(templatesRoot: string, templateName: string): void {
  const available = readdirSync(templatesRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  if (!available.includes(templateName)) {
    throw new GenerationError([
      `Plantilla no encontrada: "${templateName}". Disponibles: ${available.join(", ")}.`,
    ]);
  }
}

function readRepo(repoRoot: string, path: string): string {
  const normalized = normalizeRelativePath(path);
  let absolute = resolve(repoRoot, normalized);
  if (!existsSync(absolute) || !statSync(absolute).isFile()) {
    // En la copia empaquetada los dotfiles que npm ignora viven con prefijo `_`.
    const aliased = normalized.replace(/\.(gitignore|npmrc)$/, "_$1");
    const candidate = resolve(repoRoot, aliased);
    if (aliased !== normalized && existsSync(candidate) && statSync(candidate).isFile()) {
      absolute = candidate;
    }
  }
  if (!existsSync(absolute) || !statSync(absolute).isFile()) {
    throw new GenerationError([`Archivo declarado inexistente: ${path}`]);
  }
  // El proyecto generado se normaliza a LF: el mismo contenido en cualquier sistema, y así los
  // hashes de la línea base no dependen de cómo esté configurado `core.autocrlf`.
  return readFileSync(absolute, "utf8").replace(/\r\n/g, "\n");
}

const MINIMAL_SEED = `/**
 * Esta composición no incluye usuarios, roles, permisos ni organizaciones,
 * así que el seed del administrador inicial no aplica. El archivo existe porque
 * el script db:seed es estándar en todos los proyectos generados.
 */
console.log("Seed omitido: la composición no incluye identidad ni organizaciones.");
`;

interface BuiltProject {
  readonly preview: GenerationPreview;
  readonly files: FileSet;
}

/** Construye el proyecto en memoria (sin escribir) y devuelve también el conjunto escritor. */
function buildProject(options: GenerateOptions): BuiltProject {
  const nameError = validateProjectName(options.projectName);
  if (nameError) {
    throw new GenerationError([nameError]);
  }
  const repoRoot = options.repoRoot ?? defaultRepoRoot();
  const templatesRoot = options.templatesRoot ?? join(repoRoot, "tooling/templates");
  const templateName = options.templateName ?? "app";
  if (!existsSync(templatesRoot)) {
    throw new GenerationError([`No se encuentra el directorio de plantillas: ${templatesRoot}`]);
  }
  unknownTemplateFiles(templatesRoot, templateName);
  const templateDir = join(templatesRoot, templateName);

  const tenancyMode = options.tenancyMode ?? "multi";
  const selection = options.modules && options.modules.length > 0 ? options.modules : ["core"];
  const plan = planModules(selection, tenancyMode);
  if (plan.errors.length > 0) {
    throw new GenerationError(plan.errors);
  }
  const manifests = plan.order.map((id) => {
    const manifest = getModule(id);
    if (!manifest) {
      throw new GenerationError([`Módulo del plan sin manifiesto: ${id}`]);
    }
    return manifest;
  });

  const files = new FileSet();
  const warnings: string[] = [...plan.warnings];

  // 1. Plantilla base (solo configuración propia del proyecto).
  for (const file of PLATFORM_TEMPLATE_FILES) {
    if (!listTemplateFiles(templateDir).includes(file)) {
      throw new GenerationError([`La plantilla ${templateName} no contiene ${file}.`]);
    }
  }
  for (const file of listTemplateFiles(templateDir)) {
    files.add(
      file,
      readRepo(templateDir, file).replaceAll("__PROJECT_NAME__", options.projectName),
      `plantilla:${templateName}/${file}`,
    );
  }

  // 2. Base de plataforma compartida y configuración.
  const resolvedIds = new Set(plan.resolved);
  for (const shared of PLATFORM_SHARED_FILES) {
    if (shared.requires && !resolvedIds.has(shared.requires)) {
      continue;
    }
    files.addFromRepo(repoRoot, shared.file);
  }
  for (const configuration of PLATFORM_CONFIGURATION_FILES) {
    files.addFromRepo(repoRoot, configuration);
  }

  // 3. Prisma: esquema y migraciones reales filtrados por la composición.
  const schemaSource = readRepo(repoRoot, "apps/api/prisma/schema.prisma");
  const manifestIssues = verifyManifests(manifests, {
    schema: schemaSource,
    readFile: (path) => readRepo(repoRoot, path),
    groups: COMPOSITION_GROUPS,
  });
  if (manifestIssues.length > 0) {
    throw new GenerationError(manifestIssues.map((issue) => issue.message));
  }
  const parsedSchema = parsePrismaSchema(schemaSource);
  const selectedModels = [...new Set(manifests.flatMap((manifest) => manifest.database.models))];
  const composedSchema = composePrismaSchema(parsedSchema, selectedModels);
  const knownTables = new Set([...parsedSchema.models.values()].map((model) => model.table));
  const migrationNames = [
    ...new Set(manifests.flatMap((manifest) => manifest.database.migrations)),
  ].sort();
  if (migrationNames.length === 0) {
    throw new GenerationError([
      "La composición no incluye ningún módulo con migraciones. Añade `core` o un módulo de negocio (por ejemplo, `products`).",
    ]);
  }
  const migrationSources = migrationNames.map((name) => ({
    name,
    sql: readRepo(repoRoot, `apps/api/prisma/migrations/${name}/migration.sql`),
  }));
  // Propietario de cada tabla y de cada enum: el módulo que declara el modelo. Se calcula sobre
  // el catálogo completo para poder atribuir sentencias que tocan tablas fuera de la composición.
  const tableModules = new Map<string, string>();
  for (const manifest of CATALOG) {
    for (const model of manifest.database.models) {
      const table = parsedSchema.models.get(model)?.table;
      if (table) {
        tableModules.set(table, manifest.id);
      }
    }
  }
  const enumModules = new Map<string, string>();
  for (const [enumName, enumBlock] of parsedSchema.enums) {
    const owner = CATALOG.find((manifest) =>
      manifest.database.models.some((model) =>
        parsedSchema.models.get(model)?.fields.some((field) => field.type === enumName),
      ),
    );
    if (owner) {
      enumModules.set(enumBlock.type, owner.id);
    }
  }
  const composedMigrations = composeMigrations(migrationSources, {
    knownTables,
    tables: new Set(composedSchema.tables),
    enums: new Set(composedSchema.enumTypes),
    tableModules,
    enumModules,
    moduleOrder: globalModuleOrder(),
    modules: new Set(plan.resolved),
  });
  warnings.push(...composedMigrations.warnings);
  files.add(
    "apps/api/prisma/schema.prisma",
    `// Esquema compuesto por create-saintstack-app para la composición ${plan.resolved.join(", ")}.\n${composedSchema.schema}`,
    "transformado:apps/api/prisma/schema.prisma",
  );
  for (const migration of composedMigrations.migrations) {
    files.add(
      `apps/api/prisma/migrations/${migration.name}/migration.sql`,
      migration.sql,
      `transformado:migración ${migration.name}`,
    );
  }
  files.addFromRepo(repoRoot, "apps/api/prisma/migrations/migration_lock.toml");

  // El facade de Prisma se adapta a la composición: solo los delegados de los modelos presentes.
  files.add(
    "apps/api/src/infrastructure/prisma/prisma.service.ts",
    transformPrismaService(
      readRepo(repoRoot, "apps/api/src/infrastructure/prisma/prisma.service.ts"),
      selectedModels,
    ),
    "transformado:apps/api/src/infrastructure/prisma/prisma.service.ts",
  );

  // 3b. RLS multiempresa (ADR 046): el SQL de la plataforma se reparte por módulo para que cada
  // proyecto reciba políticas solo de las tablas de su composición, con nombres estables.
  const rls = composeRlsMigrations({
    sql: readRepo(repoRoot, `apps/api/prisma/migrations/${RLS_MIGRATION_SOURCE}/migration.sql`),
    knownTables,
    composedTables: new Set(composedSchema.tables),
    tableModules,
    moduleOrder: globalModuleOrder(),
    modules: new Set(plan.resolved),
  });
  warnings.push(...rls.warnings);
  for (const migration of rls.files) {
    files.add(
      `apps/api/prisma/migrations/${migration.name}/migration.sql`,
      migration.sql,
      `transformado:migración RLS ${migration.name}`,
    );
  }

  // Migraciones escritas en el proyecto: las de la composición más las de RLS de este generador.
  const projectMigrations = [...composedMigrations.migrations, ...rls.files];

  // 4. Seed: permisos reales filtrados; identidad completa o seed explicativo.
  const seedSource = readRepo(repoRoot, "apps/api/prisma/seed.ts");
  const availablePermissions = parseSeedPermissions(seedSource);
  const selectedPermissions = [
    ...new Set(manifests.flatMap((manifest) => manifest.security.permissions)),
  ];
  const hasIdentity = SEED_IDENTITY_MODELS.every((model) => selectedModels.includes(model));
  files.add(
    "apps/api/prisma/seed.ts",
    hasIdentity
      ? filterSeedPermissions(seedSource, selectedPermissions)
      : MINIMAL_SEED,
    "transformado:apps/api/prisma/seed.ts",
  );
  const declaredPermissionCodes = selectedPermissions.filter(
    (code) => !availablePermissions.some((permission) => permission.code === code),
  );
  if (declaredPermissionCodes.length > 0) {
    throw new GenerationError(
      declaredPermissionCodes.map(
        (code) => `Permiso declarado en un manifiesto pero ausente del seed: ${code}`,
      ),
    );
  }

  // 5. AppModule: configuración real + módulos de la composición en orden.
  const appModuleSource = readRepo(repoRoot, "apps/api/src/app.module.ts");
  const nestModules = manifests
    .map((manifest) => {
      const className = manifest.backend.nestModule;
      if (!className) {
        return null;
      }
      return {
        id: manifest.id,
        className,
        importPath: nestModuleImportPath(manifest.id, manifest.backend.files),
      };
    })
    .filter((entry): entry is { id: string; className: string; importPath: string } => entry !== null);
  files.add(
    "apps/api/src/app.module.ts",
    transformAppModule(appModuleSource, nestModules),
    "transformado:apps/api/src/app.module.ts",
  );

  // 6. Archivos exclusivos de cada módulo (backend, frontend y sus páginas).
  // Las pruebas transversales solo se copian si todos sus módulos están en la composición:
  // importan servicios de módulos ausentes y romperían el typecheck del proyecto generado.
  for (const manifest of manifests) {
    for (const file of [
      ...manifest.backend.files,
      ...manifest.frontend.files,
      ...manifest.frontend.shared,
      ...manifest.frontend.routes.map((route) => route.page),
      ...manifest.quality.unitTests,
      ...manifest.quality.integrationTests,
      ...manifest.quality.e2eTests,
      ...manifest.quality.docs,
    ]) {
      if (!files.has(file)) {
        files.add(file, readRepo(repoRoot, file), file);
      }
    }
    for (const test of manifest.quality.conditionalIntegrationTests) {
      const missing = test.requiresModules.filter((id) => !resolvedIds.has(id));
      if (missing.length > 0) {
        warnings.push(
          `No se copia ${test.file}: requiere ${missing.join(", ")} y la composición no los incluye.`,
        );
        continue;
      }
      if (!files.has(test.file)) {
        files.add(test.file, readRepo(repoRoot, test.file), test.file);
      }
    }
  }

  // 7. Navegación, shell y layout del frontend.
  const missingIcons = manifests
    .flatMap((manifest) => manifest.frontend.navigation)
    .filter((item) => !item.icon);
  if (missingIcons.length > 0) {
    throw new GenerationError(
      missingIcons.map(
        (item) => `La navegación ${item.href} no declara icono en su manifiesto (campo icon).`,
      ),
    );
  }
  const navigation: NavigationEntry[] = manifests.flatMap((manifest) =>
    manifest.frontend.navigation.map((item) => ({
      label: item.label,
      href: item.href,
      icon: item.icon ?? "Circle",
    })),
  );
  validateNavigation(navigation);
  const routeHrefs = new Set(
    manifests.flatMap((manifest) => manifest.frontend.routes.map((route) => route.path)),
  );
  const navigationWithoutRoute = navigation.filter((item) => !routeHrefs.has(item.href));
  if (navigationWithoutRoute.length > 0) {
    throw new GenerationError(
      navigationWithoutRoute.map((item) => `Navegación sin ruta declarada: ${item.href}`),
    );
  }
  const hasAuth = resolvedIds.has("auth");
  if (navigation.length > 0 && !hasAuth) {
    throw new GenerationError([
      "La composición declara navegación pero no incluye auth: el shell autenticado no puede generarse.",
    ]);
  }
  const firstHref = navigation[0]?.href ?? null;

  if (hasAuth && navigation.length > 0) {
    files.add(
      "apps/web/features/shell/navigation.ts",
      buildNavigationFile(navigation),
      "generado:navegación",
    );
    files.add(
      "apps/web/features/shell/app-shell.tsx",
      buildAppShellFile(options.projectName),
      "generado:app-shell",
    );
  }
  files.add(
    "apps/web/app/layout.tsx",
    transformRootLayout(readRepo(repoRoot, "apps/web/app/layout.tsx"), {
      projectName: options.projectName,
      withShell: hasAuth && navigation.length > 0,
    }),
    "transformado:apps/web/app/layout.tsx",
  );
  files.add(
    "apps/web/app/page.tsx",
    buildHomePage({
      firstHref,
      moduleLabels: moduleLabels(plan.order),
    }),
    "generado:página de inicio",
  );

  // 8. Paquetes de las aplicaciones (sin dependencias del workspace).
  files.add(
    "apps/api/package.json",
    transformApiPackage(readRepo(repoRoot, "apps/api/package.json"), options.projectName),
    "transformado:apps/api/package.json",
  );
  files.add(
    "apps/web/package.json",
    transformWebPackage(readRepo(repoRoot, "apps/web/package.json"), options.projectName),
    "transformado:apps/web/package.json",
  );

  // 9. Configuración del proyecto: entorno, Docker, README y platform.config.json.
  files.add(
    ".env.example",
    buildEnvExample(options.projectName, manifests, tenancyMode),
    "generado:.env.example",
  );
  files.add("docker-compose.yml", buildDockerCompose(options.projectName), "generado:docker-compose");
  files.add("docker-compose.prod.yml", buildProductionCompose(options.projectName), "generado:docker-compose-prod");
  files.add("docker/Dockerfile.api", buildApiDockerfile(), "generado:Dockerfile.api");
  files.add("docker/Dockerfile.web", buildWebDockerfile(), "generado:Dockerfile.web");
  files.add(".dockerignore", buildDockerIgnore(), "generado:.dockerignore");
  files.add(".github/workflows/ci.yml", buildAppCi(), "generado:CI de la aplicación");
  files.add(
    "README.md",
    buildReadme({
      projectName: options.projectName,
      tenancyMode,
      modules: manifests,
      routes: manifests.flatMap((manifest) =>
        manifest.frontend.navigation.map((item) => ({ path: item.href, label: item.label })),
      ),
    }),
    "generado:README",
  );
  files.add(
    CONFIG_FILE,
    `${JSON.stringify(buildPlatformConfig(options.projectName, templateName, plan.resolved, tenancyMode), null, 2)}\n`,
    "generado:platform.config.json",
  );

  // 9.5. Metadatos de procedencia y línea base (ADR 033). El lock describe la composición y el
  // hash de cada archivo; la línea base conserva el contenido para el merge de tres vías (ADR 034).
  const { lock, baseline } = buildLock({
    generatedAt: new Date().toISOString(),
    template: templateName,
    tenancyMode,
    modules: manifests.map((manifest) => ({ id: manifest.id, version: manifest.version })),
    packages: PUBLISHED_VERSIONS,
    migrations: projectMigrations.map((migration) => migration.name),
    schemaContent: files.content("apps/api/prisma/schema.prisma") ?? "",
    files: files.list().map((file) => ({ path: file.path, content: files.content(file.path) ?? "" })),
  });
  files.add(LOCK_FILE, serializeLock(lock), "generado:platform.lock.json");
  for (const blob of baseline) {
    files.add(blob.path, blob.content, "generado:línea base");
  }

  // 10. Validación estructural antes de tocar el disco.
  const issues = validateGeneratedProject({
    files,
    plan,
    manifests,
    schemaModels: composedSchema.models,
    schemaTables: composedSchema.tables,
    migrations: projectMigrations,
    navigation,
    tenancyMode,
    selectedPermissions,
    publishedVersions: PUBLISHED_VERSIONS,
  });
  if (issues.length > 0) {
    throw new GenerationError(issues);
  }

  return {
    preview: {
      projectName: options.projectName,
      tenancyMode,
      templateName,
      plan,
      manifests,
      files: files.list(),
      warnings: [...new Set(warnings)],
      models: composedSchema.models,
      tables: composedSchema.tables,
      migrations: composedMigrations.migrations,
    },
    files,
  };
}

/** Calcula el proyecto sin escribir nada (vista previa del CLI). */
export function planGeneration(options: GenerateOptions): GenerationPreview {
  return buildProject(options).preview;
}

/**
 * Proyecto compuesto con su contenido en memoria, sin escribir nada. Lo usa `saintstack diff` para
 * obtener el árbol "theirs" de la versión destino sin generar en disco.
 */
export function planProjectTree(options: GenerateOptions): {
  readonly preview: GenerationPreview;
  readonly files: ReadonlyMap<string, string>;
} {
  const { preview, files } = buildProject(options);
  return {
    preview,
    files: new Map(files.list().map(({ path }) => [path, files.content(path) ?? ""])),
  };
}

/** Genera el proyecto en disco de forma atómica y devuelve el resultado validado. */
export function generateProject(options: GenerateOptions): GenerationResult {
  const { preview, files } = buildProject(options);
  files.commit(options.targetDir);
  return { ...preview, projectDir: resolve(options.targetDir) };
}

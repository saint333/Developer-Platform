#!/usr/bin/env node
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import {
  CATALOG,
  COMPOSITION_GROUPS,
  MODULE_IDS,
  PRESETS,
  validatePlatformConfig,
  type CompositionPlan,
} from "@saint333/module-catalog";
import {
  CONFIG_FILE,
  generateProject,
  planGeneration,
  validateProjectName,
  type GenerateOptions,
  type GenerationPreview,
} from "./generate.js";
import { findPlatformRoot } from "./generation/paths.js";
import { parseModuleList, planModules } from "./modules.js";

/**
 * CLI de Developer Platform (FASE 4, ADR 029).
 *
 * Comandos:
 *   create-saintstack-app <nombre> [--modules=...] [--tenancy=...] [--out=...] [--preview]
 *   create-saintstack-app --list-modules
 *   create-saintstack-app --plan --modules=...
 *   create-saintstack-app --validate-config <ruta>
 */

/** Inicializa un repositorio Git con un commit inicial. Falla si Git no está disponible. */
function initGit(cwd: string): void {
  execFileSync("git", ["init", "--quiet"], { cwd, stdio: "ignore" });
  execFileSync("git", ["add", "--all"], { cwd, stdio: "ignore" });
  execFileSync("git", ["commit", "--quiet", "-m", "chore(root): crear proyecto desde la plantilla base"], {
    cwd,
    stdio: "ignore",
  });
}

/** Instala dependencias con pnpm, como exige el monorepo (ADR 001). */
function installDependencies(cwd: string): void {
  // En Windows pnpm es un shim `pnpm.cmd`, que solo se resuelve con shell.
  execFileSync("pnpm", ["install"], { cwd, stdio: "inherit", shell: process.platform === "win32" });
}

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = findPlatformRoot(here);
const TEMPLATE_NAME_PATTERN = /^[a-z][a-z0-9-]*$/;

function printModules(): void {
  const lines: string[] = ["Presets (alias que se expanden a módulos reales):"];
  for (const preset of PRESETS) {
    lines.push(`  ${preset.id} — ${preset.label}: ${preset.modules.join(", ")}`);
  }
  lines.push("", `Módulos (${String(CATALOG.length)}):`);
  for (const manifest of CATALOG) {
    const dependencies = manifest.dependencies.required.map((dependency) => dependency.id);
    const requires = dependencies.length > 0 ? ` requiere: ${dependencies.join(", ")}` : "";
    lines.push(`  ${manifest.id} — ${manifest.name} [${manifest.category}, v${manifest.version}]${requires}`);
  }
  process.stdout.write(`${lines.join("\n")}\n`);
}

function printPlan(plan: CompositionPlan): void {
  const requested = plan.requested.join(", ") || "(ninguna)";
  const selection = plan.selection.join(", ") || "(ninguna)";
  const lines: string[] = [
    `Selección solicitada: ${requested}`,
    `Módulos en la composición (${String(plan.resolved.length)}): ${plan.resolved.join(", ")}`,
  ];
  if (selection !== requested) {
    lines.push(`Selección tras expandir presets: ${selection}`);
  }
  if (plan.added.length > 0) {
    lines.push("", "Añadidos automáticamente (dependencias y grupos):");
    for (const added of plan.added) {
      lines.push(`  ${added.id} — requerido por: ${added.requiredBy.join(", ")}`);
    }
  }
  if (plan.warnings.length > 0) {
    lines.push("", "Advertencias:");
    for (const warning of plan.warnings) {
      lines.push(`  ${warning}`);
    }
  }
  if (plan.errors.length > 0) {
    lines.push("", "Errores:");
    for (const error of plan.errors) {
      lines.push(`  ${error}`);
    }
  } else {
    lines.push("", "Orden de composición:");
    plan.order.forEach((id, position) => {
      lines.push(`  ${String(position + 1)}. ${id}`);
    });
  }
  process.stdout.write(`${lines.join("\n")}\n`);
}

function printPreview(preview: GenerationPreview): void {
  // La línea base es metadatos: no se lista como archivo del proyecto, solo se cuenta.
  const projectFiles = preview.files.filter((file) => !file.path.startsWith(".platform/"));
  const baselineBlobs = preview.files.length - projectFiles.length;
  const lines: string[] = [
    `Vista previa: ${preview.projectName} (plantilla ${preview.templateName}, tenancy ${preview.tenancyMode})`,
    `${String(projectFiles.length)} archivos${
      baselineBlobs > 0 ? ` + ${String(baselineBlobs)} blobs de línea base` : ""
    }, ${String(preview.models.length)} modelos Prisma, ${String(preview.tables.length)} tablas, ${String(preview.migrations.length)} migraciones.`,
  ];
  lines.push("", "Modelos:");
  lines.push(`  ${preview.models.join(", ")}`);
  lines.push("", "Migraciones:");
  for (const migration of preview.migrations) {
    lines.push(`  ${migration.name} (${String(migration.statements)} sentencias, ${String(migration.skipped)} omitidas)`);
  }
  if (preview.warnings.length > 0) {
    lines.push("", "Advertencias:");
    for (const warning of preview.warnings) {
      lines.push(`  ${warning}`);
    }
  }
  lines.push("", "Archivos:");
  for (const file of projectFiles) {
    lines.push(`  ${file.path}  ← ${file.origin}`);
  }
  process.stdout.write(`${lines.join("\n")}\n`);
}

function validateConfigFile(path: string): number {
  const absolute = resolve(process.cwd(), path);
  if (!existsSync(absolute)) {
    process.stderr.write(`No se encuentra el archivo: ${absolute}\n`);
    return 1;
  }
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(absolute, "utf8"));
  } catch (error) {
    process.stderr.write(`JSON inválido en ${path}: ${error instanceof Error ? error.message : "error desconocido"}\n`);
    return 1;
  }
  const result = validatePlatformConfig(json, CATALOG, PRESETS, COMPOSITION_GROUPS);
  if (!result.ok) {
    process.stderr.write(`Configuración inválida (${path}):\n${result.issues.map((issue) => `  ${issue}`).join("\n")}\n`);
    return 1;
  }
  const config = json as { name?: unknown; template?: unknown };
  const configIssues: string[] = [];
  if (typeof config.name !== "string") {
    configIssues.push("Falta `name` (string).");
  } else {
    const nameError = validateProjectName(config.name);
    if (nameError) {
      configIssues.push(`\`name\`: ${nameError}`);
    }
  }
  if (typeof config.template !== "string" || !TEMPLATE_NAME_PATTERN.test(config.template)) {
    configIssues.push("`template` debe ser un identificador en minúsculas (por ejemplo, app).");
  } else if (!existsSync(resolve(repoRoot, "tooling/templates", config.template))) {
    configIssues.push(`La plantilla \`${config.template}\` no existe en tooling/templates.`);
  }
  if (configIssues.length > 0) {
    process.stderr.write(`Configuración inválida (${path}):\n${configIssues.map((issue) => `  ${issue}`).join("\n")}\n`);
    return 1;
  }
  process.stdout.write(`Configuración válida (${path}).\n`);
  if (result.plan) {
    printPlan(result.plan);
  }
  return 0;
}

const USAGE = [
  "Uso: create-saintstack-app <nombre-del-proyecto> [--modules=core,products] [--tenancy=single|multi] [--out=<dir>] [--preview] [--no-git] [--no-install]",
  "     create-saintstack-app --list-modules",
  "     create-saintstack-app --plan --modules=inventory,sales",
  "     create-saintstack-app --validate-config <ruta/platform.config.json>",
].join("\n");

function main(argv: string[]): number {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    strict: true,
    options: {
      "no-git": { type: "boolean", default: false },
      "no-install": { type: "boolean", default: false },
      template: { type: "string", default: "app" },
      modules: { type: "string", default: "core" },
      tenancy: { type: "string", default: "multi" },
      out: { type: "string", default: "." },
      preview: { type: "boolean", default: false },
      "list-modules": { type: "boolean", default: false },
      plan: { type: "boolean", default: false },
      "validate-config": { type: "string" },
    },
  });
  const [projectName] = positionals;

  if (values["list-modules"]) {
    printModules();
    return 0;
  }

  if (values["validate-config"]) {
    return validateConfigFile(values["validate-config"]);
  }

  if (values.tenancy !== "single" && values.tenancy !== "multi") {
    process.stderr.write(`Modo de tenancy inválido: "${values.tenancy}". Usa single o multi.\n`);
    return 1;
  }
  const tenancyMode = values.tenancy === "single" ? "single" : "multi";

  if (values.plan) {
    try {
      const plan = planModules(parseModuleList(values.modules), tenancyMode);
      printPlan(plan);
      return plan.errors.length > 0 ? 1 : 0;
    } catch (error) {
      process.stderr.write(`${error instanceof Error ? error.message : "Error desconocido."}\n`);
      return 1;
    }
  }

  if (!projectName) {
    process.stderr.write(`${USAGE}\nMódulos disponibles: ${MODULE_IDS.join(", ")}\nPresets: ${PRESETS.map((preset) => preset.id).join(", ")}\n`);
    return 1;
  }

  const nameError = validateProjectName(projectName);
  if (nameError) {
    process.stderr.write(`${nameError}\n`);
    return 1;
  }
  const templateName = values.template;
  if (!TEMPLATE_NAME_PATTERN.test(templateName)) {
    process.stderr.write(`Plantilla inválida: "${templateName}".\n`);
    return 1;
  }

  const targetDir = resolve(process.cwd(), values.out, projectName);
  const options: GenerateOptions = {
    targetDir,
    projectName,
    templateName,
    modules: parseModuleList(values.modules),
    tenancyMode,
    // La plantilla se localiza desde la raíz del repositorio que contiene el CLI.
    repoRoot,
  };

  if (values.preview) {
    try {
      printPreview(planGeneration(options));
      process.stdout.write(`\nVista previa sin escribir. Directorio destino: ${targetDir}\n`);
      return 0;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Error desconocido.";
      process.stderr.write(`Vista previa cancelada. No se escribió nada.\n${message}\n`);
      return 1;
    }
  }

  let result: ReturnType<typeof generateProject>;
  try {
    result = generateProject(options);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Error desconocido.";
    process.stderr.write(`Generación cancelada. No se escribió ningún proyecto.\n${message}\n`);
    return 1;
  }

  const projectFileCount = result.files.filter((file) => !file.path.startsWith(".platform/")).length;
  process.stdout.write(
    `Proyecto ${result.projectName} generado en ${result.projectDir} (${String(projectFileCount)} archivos).\n` +
      `Módulos: ${result.plan.resolved.join(", ")}\n` +
      `Modelos Prisma: ${String(result.models.length)} · tablas: ${String(result.tables.length)} · migraciones: ${String(result.migrations.length)}\n` +
      `Modo de tenancy: ${result.tenancyMode} · configuración: ${CONFIG_FILE}\n`,
  );
  if (result.warnings.length > 0) {
    process.stdout.write(`Advertencias:\n${result.warnings.map((warning) => `  ${warning}`).join("\n")}\n`);
  }
  if (!values["no-git"]) {
    try {
      initGit(result.projectDir);
      process.stdout.write("Repositorio Git inicializado.\n");
    } catch {
      process.stderr.write("No se pudo inicializar Git; el proyecto generado es válido igualmente.\n");
    }
  }

  const nextSteps =
    `\nSiguientes pasos:\n  cd ${join(values.out, projectName)}\n` +
    "  cp .env.example .env   # ajusta POSTGRES_PORT si 5433 está ocupado\n" +
    "  docker compose up -d\n  pnpm db:deploy\n  pnpm db:roles        # rol de runtime sujeto a RLS (ADR 046)\n  pnpm db:seed\n  pnpm dev\n";

  if (!values["no-install"]) {
    process.stdout.write("Instalando dependencias con pnpm...\n");
    try {
      installDependencies(result.projectDir);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Error desconocido.";
      process.stderr.write(
        `El proyecto se escribió en ${result.projectDir}, pero la instalación de dependencias falló.\n` +
          `${message}\nReintenta: cd ${result.projectDir} && pnpm install\n`,
      );
      return 2;
    }
  }

  process.stdout.write(nextSteps);
  return 0;
}

process.exitCode = main(process.argv.slice(2));

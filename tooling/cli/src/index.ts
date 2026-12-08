#!/usr/bin/env node
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import {
  CATALOG,
  MODULE_IDS,
  PRESETS,
  validatePlatformConfig,
  type CompositionPlan,
} from "@saint333/module-catalog";
import { generateProject, validateProjectName } from "./generate.js";
import { parseModuleList, planModules } from "./modules.js";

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
const templatesRoot = resolve(here, "../../templates");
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
  const lines: string[] = [
    `Selección solicitada: ${plan.requested.join(", ") || "(ninguna)"}`,
    `Módulos en la composición (${String(plan.resolved.length)}): ${plan.resolved.join(", ")}`,
  ];
  if (plan.added.length > 0) {
    lines.push("", "Añadidos automáticamente por dependencias:");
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
  const result = validatePlatformConfig(json, CATALOG, PRESETS);
  if (!result.ok) {
    process.stderr.write(`Configuración inválida (${path}):\n${result.issues.map((issue) => `  ${issue}`).join("\n")}\n`);
    return 1;
  }
  process.stdout.write(`Configuración válida (${path}).\n`);
  if (result.plan) {
    printPlan(result.plan);
  }
  return 0;
}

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

  if (values.plan) {
    if (values.tenancy !== "single" && values.tenancy !== "multi") {
      process.stderr.write(`Modo de tenancy inválido: "${values.tenancy}". Usa single o multi.\n`);
      return 1;
    }
    try {
      const plan = planModules(parseModuleList(values.modules), values.tenancy);
      printPlan(plan);
      return plan.errors.length > 0 ? 1 : 0;
    } catch (error) {
      process.stderr.write(`${error instanceof Error ? error.message : "Error desconocido."}\n`);
      return 1;
    }
  }

  if (!projectName) {
    process.stderr.write(
      "Uso: create-saint333-app <nombre-del-proyecto> [--template=app] [--modules=core,users] [--tenancy=single|multi] [--no-git] [--no-install]\n" +
        "     create-saint333-app --list-modules\n" +
        "     create-saint333-app --plan --modules=inventory,sales\n" +
        "     create-saint333-app --validate-config <ruta/platform.config.json>\n" +
        `Módulos disponibles: ${MODULE_IDS.join(", ")}\n` +
        `Presets: ${PRESETS.map((preset) => preset.id).join(", ")}\n`,
    );
    return 1;
  }

  const nameError = validateProjectName(projectName);
  if (nameError) {
    process.stderr.write(`${nameError}\n`);
    return 1;
  }

  const templateName = values.template;
  if (values.tenancy !== "single" && values.tenancy !== "multi") {
    process.stderr.write(`Modo de tenancy inválido: "${values.tenancy}". Usa single o multi.\n`);
    return 1;
  }
  if (!TEMPLATE_NAME_PATTERN.test(templateName)) {
    process.stderr.write(`Plantilla inválida: "${templateName}".\n`);
    return 1;
  }
  const templateDir = resolve(templatesRoot, templateName);
  if (!existsSync(templateDir)) {
    process.stderr.write(`Plantilla no encontrada: "${templateName}". Disponibles: app.\n`);
    return 1;
  }

  try {
    const files = generateProject({
      templateDir,
      targetDir: resolve(process.cwd(), projectName),
      projectName,
      templateName,
      modules: parseModuleList(values.modules),
      tenancyMode: values.tenancy === "single" ? "single" : "multi",
    });
    process.stdout.write(`Proyecto ${projectName} generado (${String(files.length)} archivos).\n`);
    if (!values["no-git"]) {
      initGit(resolve(process.cwd(), projectName));
    }
    if (!values["no-install"]) {
      installDependencies(resolve(process.cwd(), projectName));
    }
    process.stdout.write(`Siguientes pasos: cd ${projectName}\n`);
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Error desconocido.";
    process.stderr.write(`${message}\n`);
    return 1;
  }
}

process.exitCode = main(process.argv.slice(2));

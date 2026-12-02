#!/usr/bin/env node
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { generateProject, validateProjectName } from "./generate.js";
import { MODULE_IDS, parseModuleList } from "./modules.js";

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
    },
  });
  const [projectName] = positionals;

  if (!projectName) {
    process.stderr.write(
      "Uso: create-saint333-app <nombre-del-proyecto> [--template=app] [--modules=core,users] [--no-git] [--no-install]\n" +
        `Módulos disponibles: ${MODULE_IDS.join(", ")}\n`,
    );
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

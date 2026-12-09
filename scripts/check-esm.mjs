#!/usr/bin/env node
/**
 * Comprueba que los paquetes publicables se pueden importar en Node ESM.
 *
 * Sin argumentos importa los paquetes del workspace. Con --packed empaqueta
 * cada paquete con `pnpm pack`, extrae el .tgz en un directorio temporal e
 * importa su entrada, resolviendo dependencias desde el node_modules del
 * paquete. Así se valida el contenido publicado sin credenciales del registry.
 */
import { execFileSync, execSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { register } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

register(new URL("./css-stub-loader.mjs", import.meta.url));

const PACKAGES = [
  { name: "@saint333/ui", directory: "packages/ui" },
  { name: "@saint333/layouts", directory: "packages/layouts" },
  { name: "@saint333/api-client", directory: "packages/api-client" },
];

async function importFrom(url, label) {
  try {
    await import(url);
    process.stdout.write(`OK ${label}\n`);
  } catch (error) {
    process.stderr.write(`FALLO ${label}\n${error instanceof Error ? error.stack : String(error)}\n`);
    throw error;
  }
}

async function checkWorkspace() {
  for (const entry of PACKAGES) {
    const url = pathToFileURL(join(root, entry.directory, "dist", "index.js")).href;
    await importFrom(url, `${entry.name} (workspace)`);
  }
}

async function checkPacked(temporary, extractedDirectories) {
  for (const entry of PACKAGES) {
    const packageDirectory = join(root, entry.directory);
    const output = execSync(`pnpm pack --pack-destination "${temporary}"`, {
      cwd: packageDirectory,
      encoding: "utf8",
    }).trim();
    const tarball = output.split(/\r?\n/).at(-1);
    if (!tarball || !existsSync(tarball)) {
      throw new Error(`pnpm pack no generó el artefacto de ${entry.name}: ${output}`);
    }
    // Se extrae dentro del paquete para heredar su node_modules sin symlinks.
    const extractDirectory = mkdtempSync(join(packageDirectory, ".pack-check-"));
    extractedDirectories.push(extractDirectory);
    copyFileSync(tarball, join(extractDirectory, "artifact.tgz"));
    execFileSync("tar", ["-xzf", "artifact.tgz"], { cwd: extractDirectory, stdio: "ignore" });
    const entryFile = join(extractDirectory, "package", "dist", "index.js");
    if (!existsSync(entryFile)) {
      throw new Error(`El artefacto de ${entry.name} no contiene dist/index.js.`);
    }
    await importFrom(pathToFileURL(entryFile).href, `${entry.name} (tgz)`);
  }
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const packed = process.argv.includes("--packed");
const temporary = mkdtempSync(join(tmpdir(), "saint333-esm-"));
const extractedDirectories = [];

try {
  if (packed) {
    await checkPacked(temporary, extractedDirectories);
  } else {
    await checkWorkspace();
  }
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
} finally {
  for (const directory of extractedDirectories) {
    rmSync(directory, { recursive: true, force: true });
  }
  rmSync(temporary, { recursive: true, force: true });
}

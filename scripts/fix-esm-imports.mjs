#!/usr/bin/env node
/**
 * Añade la extensión .js a los especificadores relativos del JavaScript y las
 * declaraciones emitidos por tsc. Node ESM no resuelve "./lib/utils": exige
 * "./lib/utils.js". Los bundlers aceptan ambas formas, así que normalizar el
 * artefacto no cambia la API ni obliga a tocar las fuentes.
 *
 * Uso: node scripts/fix-esm-imports.mjs <directorio> [<directorio>...]
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";

const EXTENSIONS = new Set([".js", ".mjs", ".cjs", ".json", ".css"]);
const IMPORT_PATTERN = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)["'](\.{1,2}\/[^"']*)["']/g;

function isRelativeWithoutExtension(specifier) {
  if (!specifier.startsWith("./") && !specifier.startsWith("../")) {
    return false;
  }
  if (EXTENSIONS.has(extname(specifier)) || specifier.includes("?")) {
    return false;
  }
  return true;
}

function resolveSpecifier(file, specifier) {
  const base = resolve(dirname(file), specifier);
  if (existsSync(`${base}.js`) || existsSync(`${base}.d.ts`)) {
    return `${specifier}.js`;
  }
  if (existsSync(join(base, "index.js"))) {
    return `${specifier}/index.js`;
  }
  throw new Error(
    `No se puede resolver "${specifier}" desde ${file}. ` +
      "El import relativo no tiene destino .js en el artefacto.",
  );
}

export function fixFile(file) {
  const source = readFileSync(file, "utf8");
  let replacements = 0;
  const output = source.replace(IMPORT_PATTERN, (match, prefix, specifier) => {
    if (!isRelativeWithoutExtension(specifier)) {
      return match;
    }
    replacements += 1;
    return `${prefix}"${resolveSpecifier(file, specifier)}"`;
  });
  if (output !== source) {
    writeFileSync(file, output);
  }
  return replacements;
}

function* walk(directory) {
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) {
      yield* walk(path);
    } else if (path.endsWith(".js") || path.endsWith(".d.ts")) {
      yield path;
    }
  }
}

export function fixDirectory(directory) {
  const root = resolve(directory);
  if (!existsSync(root)) {
    throw new Error(`No existe el directorio ${root}.`);
  }
  let files = 0;
  let replacements = 0;
  for (const file of walk(root)) {
    const changed = fixFile(file);
    if (changed > 0) {
      files += 1;
      replacements += changed;
    }
  }
  return { files, replacements };
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const targets = process.argv.slice(2);
  if (targets.length === 0) {
    process.stderr.write("Uso: node scripts/fix-esm-imports.mjs <directorio>...\n");
    process.exitCode = 1;
  } else {
    try {
      for (const target of targets) {
        const result = fixDirectory(target);
        process.stdout.write(
          `${target}: ${String(result.files)} archivos, ${String(result.replacements)} especificadores normalizados.\n`,
        );
      }
    } catch (error) {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 1;
    }
  }
}

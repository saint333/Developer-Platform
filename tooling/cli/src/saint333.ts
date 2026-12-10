#!/usr/bin/env node
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { APP_CONFIG_FILE, findAppRoot, readApp } from "./lifecycle/detect.js";
import { buildDiffPlan, formatDiffPlan } from "./lifecycle/diff.js";
import { buildDoctorReport, formatDoctorReport } from "./lifecycle/doctor.js";
import { checkOutdated, formatOutdated } from "./lifecycle/outdated.js";

/**
 * CLI de ciclo de vida de una aplicación generada (FASE 6, ADR 033–036).
 *
 * Comandos:
 *   saint333 doctor   [--json] [--dir <ruta>]
 *   saint333 outdated [--json] [--offline] [--dir <ruta>]
 *   saint333 diff     [--to <X.Y.Z>] [--json] [--dir <ruta>]
 *
 * `upgrade` llega en la subfase siguiente; no se anuncia hasta estar implementado.
 */

const USAGE = [
  "Uso: saint333 doctor   [--json] [--dir <ruta>]",
  "     saint333 outdated [--json] [--offline] [--dir <ruta>]",
  "     saint333 diff     [--to <X.Y.Z>] [--json] [--dir <ruta>]",
  "",
  "Comandos de ciclo de vida de una aplicación generada.",
  "  doctor     Estado de metadatos, integridad, migraciones y problemas.",
  "  outdated   Paquetes de plataforma con actualización disponible y su riesgo.",
  "  diff       Plan de tres vías contra una versión de la plataforma, sin escribir.",
].join("\n");

function main(argv: string[]): number {
  const [command, ...rest] = argv;
  if (!command || command === "--help" || command === "-h") {
    process.stdout.write(`${USAGE}\n`);
    return command ? 0 : 1;
  }

  let values: { json: boolean; dir?: string; offline: boolean; to?: string };
  try {
    const parsed = parseArgs({
      args: rest,
      strict: true,
      allowPositionals: false,
      options: {
        json: { type: "boolean", default: false },
        dir: { type: "string" },
        offline: { type: "boolean", default: false },
        to: { type: "string" },
      },
    });
    values = {
      json: parsed.values.json,
      dir: parsed.values.dir,
      offline: parsed.values.offline,
      to: parsed.values.to,
    };
  } catch (error) {
    process.stderr.write(
      `${error instanceof Error ? error.message : "Argumentos inválidos."}\n${USAGE}\n`,
    );
    return 1;
  }

  const start = resolve(values.dir ?? process.cwd());
  const root = findAppRoot(start);
  if (!root) {
    process.stderr.write(
      `No se encontró ${APP_CONFIG_FILE} desde ${start}. Ejecuta el comando dentro de una aplicación generada o usa --dir.\n`,
    );
    return 1;
  }

  if (command === "doctor") {
    const report = buildDoctorReport(root);
    process.stdout.write(
      values.json ? `${JSON.stringify(report, null, 2)}\n` : formatDoctorReport(report),
    );
    return report.problems.length > 0 ? 1 : 0;
  }

  if (command === "outdated") {
    const state = readApp(root);
    if (!state.lock) {
      process.stderr.write(
        "Sin platform.lock.json: no hay paquetes registrados que comparar. La aplicación se generó antes de Fase 6.\n",
      );
      return 1;
    }
    const entries = checkOutdated(state.lock, { offline: values.offline });
    process.stdout.write(
      values.json ? `${JSON.stringify(entries, null, 2)}\n` : formatOutdated(entries),
    );
    return 0;
  }

  if (command === "diff") {
    try {
      const plan = buildDiffPlan(root, { version: values.to });
      process.stdout.write(
        values.json ? `${JSON.stringify(plan, null, 2)}\n` : formatDiffPlan(plan),
      );
      return 0;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      process.stderr.write(`${message}\n`);
      return 1;
    }
  }

  process.stderr.write(`Comando desconocido: ${command}\n${USAGE}\n`);
  return 1;
}

process.exitCode = main(process.argv.slice(2));

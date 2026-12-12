#!/usr/bin/env node
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { APP_CONFIG_FILE, findAppRoot, readApp } from "./lifecycle/detect.js";
import { buildDiffPlan, formatDiffPlan } from "./lifecycle/diff.js";
import { buildDoctorReport, formatDoctorReport } from "./lifecycle/doctor.js";
import { checkOutdated, formatOutdated } from "./lifecycle/outdated.js";
import {
  formatUpgradeResult,
  recoverInterruptedUpgrade,
  upgradeApp,
} from "./lifecycle/upgrade.js";
import { verifyBackupByRestore } from "./lifecycle/restore.js";

/**
 * CLI de ciclo de vida de una aplicación generada (FASE 6, ADR 033–036).
 *
 * Comandos:
 *   saintstack doctor   [--json] [--dir <ruta>]
 *   saintstack outdated [--json] [--offline] [--dir <ruta>]
 *   saintstack diff     [--to <X.Y.Z>] [--json] [--dir <ruta>]
 *   saintstack upgrade  [--to <X.Y.Z>] [--module <id>]... [--dry-run|--check] [--migrate]
 *                     [--backup <archivo>|--allow-destructive] [--allow-major]
 *                     [--database-url <url>] [--recover-files] [--json] [--dir <ruta>]
 *   saintstack verify-backup --backup <archivo> [--database-url <url>] [--json]
 *
 * Códigos: 0 correcto o ya al día, 1 uso o metadatos inválidos, 2 escritura fallida y revertida
 * (o paso posterior fallido), 3 conflictos (sin sobrescribir), 4 salto de versión mayor sin
 * `--allow-major`, 5 migración fallida o esquema desalineado, 6 migración destructiva sin copia,
 * 7 otra actualización en curso, 8 actualización interrumpida pendiente de recuperación.
 */

const USAGE = [
  "Uso: saintstack doctor   [--json] [--dir <ruta>]",
  "     saintstack outdated [--json] [--offline] [--dir <ruta>]",
  "     saintstack diff     [--to <X.Y.Z>] [--json] [--dir <ruta>]",
  "     saintstack upgrade  [--to <X.Y.Z>] [--module <id>]... [--dry-run|--check] [--migrate]",
  "                       [--backup <archivo>|--allow-destructive] [--allow-major]",
  "                       [--database-url <url>] [--recover-files] [--json] [--dir <ruta>]",
  "     saintstack verify-backup --backup <archivo> [--database-url <url>] [--json]",
  "",
  "Comandos de ciclo de vida de una aplicación generada.",
  "  doctor          Estado de metadatos, integridad, migraciones y problemas.",
  "  outdated        Paquetes de plataforma con actualización disponible y su riesgo.",
  "  diff            Plan de tres vías contra una versión de la plataforma, sin escribir.",
  "  upgrade         Aplica el plan: conserva tus cambios y deja los conflictos al lado.",
  "                  Con --recover-files restaura una actualización interrumpida antes de migrar.",
  "  verify-backup   Restaura una copia en una base temporal aislada y valida el esquema.",
].join("\n");

function main(argv: string[]): number {
  const [command, ...rest] = argv;
  if (!command || command === "--help" || command === "-h") {
    process.stdout.write(`${USAGE}\n`);
    return command ? 0 : 1;
  }

  let values: {
    json: boolean;
    dir?: string;
    offline: boolean;
    to?: string;
    module?: string[];
    migrate: boolean;
    "dry-run": boolean;
    check: boolean;
    "allow-major": boolean;
    backup?: string;
    "allow-destructive": boolean;
    "recover-files": boolean;
    "database-url"?: string;
  };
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
        module: { type: "string", multiple: true },
        migrate: { type: "boolean", default: false },
        "dry-run": { type: "boolean", default: false },
        check: { type: "boolean", default: false },
        "allow-major": { type: "boolean", default: false },
        backup: { type: "string" },
        "allow-destructive": { type: "boolean", default: false },
        "recover-files": { type: "boolean", default: false },
        "database-url": { type: "string" },
      },
    });
    values = {
      json: parsed.values.json,
      dir: parsed.values.dir,
      offline: parsed.values.offline,
      to: parsed.values.to,
      module: parsed.values.module,
      migrate: parsed.values.migrate,
      "dry-run": parsed.values["dry-run"],
      check: parsed.values.check,
      "allow-major": parsed.values["allow-major"],
      backup: parsed.values.backup,
      "allow-destructive": parsed.values["allow-destructive"],
      "recover-files": parsed.values["recover-files"],
      "database-url": parsed.values["database-url"],
    };
  } catch (error) {
    process.stderr.write(
      `${error instanceof Error ? error.message : "Argumentos inválidos."}\n${USAGE}\n`,
    );
    return 1;
  }

  if (command === "verify-backup") {
    if (!values.backup) {
      process.stderr.write("Falta --backup <archivo>.\n");
      return 1;
    }
    const databaseUrl = values["database-url"] ?? process.env["DATABASE_URL"];
    const verification = verifyBackupByRestore(resolve(values.backup), { databaseUrl });
    process.stdout.write(
      values.json
        ? `${JSON.stringify(verification, null, 2)}\n`
        : [
            `Formato: ${verification.format}`,
            `Copia legible: ${verification.ok ? "sí" : "no"}`,
            `Restauración verificada: ${verification.restoreVerified ? "sí" : "no"}`,
            verification.evidence
              ? `Base temporal: ${verification.evidence.database} (${verification.evidence.backend}, ` +
                `${String(verification.evidence.tables)} tablas, ${String(
                  verification.evidence.migrations,
                )} migraciones, ${verification.evidence.cleanedUp ? "eliminada" : "NO eliminada"})`
              : null,
            verification.detail,
          ]
            .filter((line): line is string => line !== null)
            .join("\n") + "\n",
    );
    return verification.restoreVerified ? 0 : 6;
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

  if (command === "upgrade") {
    try {
      if (values["recover-files"]) {
        const recovery = recoverInterruptedUpgrade(root);
        process.stdout.write(
          values.json ? `${JSON.stringify(recovery, null, 2)}\n` : `${recovery.message}\n`,
        );
        return recovery.status === "manual-required" ? 8 : 0;
      }
      if (values["dry-run"] || values.check) {
        const plan = buildDiffPlan(root, { version: values.to, extraModules: values.module });
        process.stdout.write(
          values.json ? `${JSON.stringify(plan, null, 2)}\n` : formatDiffPlan(plan),
        );
        return values.check && plan.conflicts.length > 0 ? 3 : 0;
      }
      const result = upgradeApp(root, {
        version: values.to,
        extraModules: values.module,
        migrate: values.migrate,
        allowMajor: values["allow-major"],
        backup: values.backup,
        allowDestructive: values["allow-destructive"],
        ...(values["database-url"] ? { databaseUrl: values["database-url"] } : {}),
      });
      process.stdout.write(
        values.json ? `${JSON.stringify(result, null, 2)}\n` : formatUpgradeResult(result),
      );
      switch (result.outcome) {
        case "up-to-date":
        case "applied":
          return 0;
        case "rolled-back":
        case "post-step-failed":
          return 2;
        case "conflicts":
          return 3;
        case "incompatible":
          return 4;
        case "migration-failed":
          return 5;
        case "destructive-blocked":
          return 6;
        case "locked":
          return 7;
        case "pending-recovery":
          return 8;
      }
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

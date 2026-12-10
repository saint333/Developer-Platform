import { readApp } from "./detect.js";

/**
 * Informe de `saint333 doctor` (Fase 6): estado de los metadatos, integridad de los archivos,
 * migraciones pendientes y problemas detectados. No escribe nada.
 */

export interface DoctorReport {
  readonly root: string;
  readonly name: string | null;
  readonly template: string | null;
  readonly platformVersion: string | null;
  readonly generator: string | null;
  readonly tenancyMode: string | null;
  readonly modules: readonly { readonly id: string; readonly version: string }[];
  readonly metadata: "ok" | "missing" | "invalid";
  readonly modified: readonly string[];
  readonly missing: readonly string[];
  readonly untracked: readonly string[];
  readonly pendingMigrations: readonly string[];
  readonly problems: readonly string[];
  readonly warnings: readonly string[];
}

const MAX_LISTED = 10;

function list(paths: readonly string[]): string[] {
  const shown = paths.slice(0, MAX_LISTED).map((path) => `  - ${path}`);
  if (paths.length > MAX_LISTED) {
    shown.push(`  … y ${String(paths.length - MAX_LISTED)} más`);
  }
  return shown;
}

export function buildDoctorReport(root: string): DoctorReport {
  const state = readApp(root);
  const problems: string[] = [];
  const warnings: string[] = [];

  problems.push(...state.configIssues);
  problems.push(...state.lockIssues);

  if (state.config && !state.lock && state.lockIssues.length === 0) {
    warnings.push(
      "Sin línea base (platform.lock.json): la aplicación no se puede actualizar todavía.",
    );
  }

  if (state.config && state.lock) {
    const configModules = [...state.config.modules].sort().join(",");
    const lockModules = Object.keys(state.lock.modules).sort().join(",");
    if (configModules !== lockModules) {
      problems.push("platform.config.json y platform.lock.json no coinciden en los módulos.");
    }
    if (state.config.tenancyMode !== state.lock.tenancyMode) {
      problems.push("platform.config.json y platform.lock.json no coinciden en el modo de tenancy.");
    }
  }

  if (state.missing.length > 0) {
    problems.push(
      `${String(state.missing.length)} archivo(s) registrados en el lock ya no existen.`,
    );
  }
  if (state.pendingMigrations.length > 0) {
    warnings.push(
      `${String(state.pendingMigrations.length)} migración(es) presentes en el proyecto y no declaradas en el lock.`,
    );
  }
  if (state.untracked.length > 0) {
    warnings.push(
      `${String(state.untracked.length)} archivo(s) nuevos no registrados en el lock.`,
    );
  }

  const metadata: DoctorReport["metadata"] = state.lock
    ? "ok"
    : state.lockIssues.length > 0
      ? "invalid"
      : "missing";

  return {
    root: state.root,
    name: state.config?.name ?? null,
    template: state.config?.template ?? null,
    platformVersion: state.lock?.platform.version ?? null,
    generator: state.lock?.platform.generator ?? null,
    tenancyMode: state.config?.tenancyMode ?? null,
    modules: state.lock
      ? Object.entries(state.lock.modules)
          .map(([id, module]) => ({ id, version: module.version }))
          .sort((left, right) => left.id.localeCompare(right.id))
      : [],
    metadata,
    modified: state.modified,
    missing: state.missing,
    untracked: state.untracked,
    pendingMigrations: state.pendingMigrations,
    problems,
    warnings,
  };
}

export function formatDoctorReport(report: DoctorReport): string {
  const lines: string[] = [
    `Aplicación: ${report.name ?? "(desconocida)"} (${report.root})`,
    `Plataforma: ${report.platformVersion ?? "—"}${report.generator ? ` (${report.generator})` : ""}`,
    `Tenancy: ${report.tenancyMode ?? "—"}`,
    `Módulos: ${
      report.modules.length > 0
        ? report.modules.map((module) => `${module.id} ${module.version}`).join(", ")
        : "—"
    }`,
    "",
    `Metadatos      ${report.metadata === "ok" ? "OK" : report.metadata === "missing" ? "AUSENTES" : "INVÁLIDOS"}`,
    `Integridad     ${String(report.modified.length)} modificado(s), ${String(report.missing.length)} ausente(s), ${String(report.untracked.length)} nuevo(s)`,
    `Migraciones    ${String(report.pendingMigrations.length)} pendiente(s)`,
  ];

  if (report.problems.length > 0) {
    lines.push("", "Problemas:");
    lines.push(...report.problems.map((problem) => `  - ${problem}`));
  }
  if (report.warnings.length > 0) {
    lines.push("", "Advertencias:");
    lines.push(...report.warnings.map((warning) => `  - ${warning}`));
  }
  if (report.modified.length > 0) {
    lines.push("", "Archivos modificados:");
    lines.push(...list(report.modified));
  }
  if (report.missing.length > 0) {
    lines.push("", "Archivos ausentes:");
    lines.push(...list(report.missing));
  }
  if (report.untracked.length > 0) {
    lines.push("", "Archivos nuevos:");
    lines.push(...list(report.untracked));
  }
  if (report.pendingMigrations.length > 0) {
    lines.push("", "Migraciones no declaradas:");
    lines.push(...list(report.pendingMigrations));
  }

  return `${lines.join("\n")}\n`;
}

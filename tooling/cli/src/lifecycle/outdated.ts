import { execSync } from "node:child_process";
import type { PlatformLock } from "./lock.js";
import { classifyUpdate, type UpdateRisk } from "./semver.js";

/**
 * `saint333 outdated`: compara los paquetes registrados en el lock con la última versión publicada
 * en GitHub Packages (ADR 016) y clasifica el riesgo del salto (ADR 036).
 *
 * La consulta usa `npm view` para reutilizar la configuración de registro y credenciales del
 * usuario; nunca imprime ni registra el token.
 */

const PACKAGE_NAME = /^(@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/;
const REGISTRY = "https://npm.pkg.github.com";

export interface OutdatedEntry {
  readonly name: string;
  readonly current: string;
  readonly latest: string | null;
  readonly risk: UpdateRisk;
}

/** Última versión publicada, o `null` si no se puede consultar. */
export function latestPublishedVersion(name: string): string | null {
  if (!PACKAGE_NAME.test(name)) {
    return null;
  }
  try {
    // `npm` es un shim en Windows y exige shell. El nombre del paquete ya está validado por
    // PACKAGE_NAME, así que no puede aportar metacaracteres a la línea de comandos.
    const output = execSync(
      `npm view ${name} version --json --registry=${REGISTRY}`,
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    );
    const parsed: unknown = JSON.parse(output);
    if (typeof parsed === "string") {
      return parsed;
    }
    if (Array.isArray(parsed)) {
      const versions = parsed as unknown[];
      const last = versions[versions.length - 1];
      return typeof last === "string" ? last : null;
    }
    return null;
  } catch {
    return null;
  }
}

export function checkOutdated(
  lock: PlatformLock,
  options: {
    readonly offline?: boolean;
    /** Inyectable en pruebas: evita depender de npm o de la red. */
    readonly lookup?: (name: string) => string | null;
  } = {},
): OutdatedEntry[] {
  const lookup = options.lookup ?? latestPublishedVersion;
  return Object.entries(lock.packages)
    .map(([name, current]) => {
      const latest = options.offline ? null : lookup(name);
      return {
        name,
        current,
        latest,
        risk: latest ? classifyUpdate(current, latest) : "unknown",
      };
    })
    .sort((left, right) => left.name.localeCompare(right.name));
}

export function formatOutdated(entries: readonly OutdatedEntry[]): string {
  if (entries.length === 0) {
    return "El lock no registra paquetes de plataforma.\n";
  }
  const width = Math.max(...entries.map((entry) => entry.name.length));
  const lines = ["Paquetes de plataforma:"];
  for (const entry of entries) {
    const name = entry.name.padEnd(width);
    if (!entry.latest) {
      lines.push(`  ${name}  ${entry.current}  (sin consultar)`);
      continue;
    }
    if (entry.risk === "none") {
      lines.push(`  ${name}  ${entry.current}  (al día)`);
      continue;
    }
    lines.push(`  ${name}  ${entry.current} → ${entry.latest}  (${entry.risk})`);
  }
  return `${lines.join("\n")}\n`;
}

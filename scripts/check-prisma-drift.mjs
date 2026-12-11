#!/usr/bin/env node
/**
 * AUD-026: comprueba que `schema.prisma` y las migraciones versionadas describen el mismo esquema.
 *
 * - Aplica todas las migraciones en una base shadow y compara con el esquema (`--exit-code`).
 * - Prueba negativa: añade un campo artificial a una copia temporal del esquema y exige que la
 *   comparación detecte el drift. No modifica el repositorio.
 *
 * Requiere SHADOW_DATABASE_URL apuntando a una base desechable: Prisma la crea y elimina.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

if (!process.env["SHADOW_DATABASE_URL"]) {
  console.error("SHADOW_DATABASE_URL es obligatoria para comprobar el drift de Prisma.");
  process.exit(1);
}

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const apiDir = join(root, "apps", "api");
// Se invoca el CLI instalado con el propio Node: evita `shell` y funciona igual en Windows y CI.
const prismaCli = join(apiDir, "node_modules", "prisma", "build", "index.js");

function diffToSchema(schemaPath) {
  return spawnSync(
    process.execPath,
    [
      prismaCli,
      "migrate",
      "diff",
      "--from-migrations",
      "prisma/migrations",
      "--to-schema",
      schemaPath,
      "--exit-code",
    ],
    {
      cwd: apiDir,
      env: process.env,
      encoding: "utf8",
    },
  );
}

function describeFailure(result) {
  return [result.stdout, result.stderr].filter(Boolean).join("\n").trim();
}

const drift = diffToSchema("prisma/schema.prisma");
if (drift.error) {
  console.error(`No se pudo ejecutar prisma migrate diff: ${drift.error.message}`);
  process.exit(1);
}
if (drift.status !== 0) {
  console.error(
    drift.status === 2
      ? "Drift detectado: las migraciones y schema.prisma no describen el mismo esquema."
      : "prisma migrate diff falló antes de comparar (revisa SHADOW_DATABASE_URL).",
  );
  const details = describeFailure(drift);
  if (details) console.error(details);
  process.exit(1);
}

const tempDir = mkdtempSync(join(tmpdir(), "prisma-drift-"));
try {
  const original = readFileSync(join(apiDir, "prisma", "schema.prisma"), "utf8");
  const probe = original.replace(
    "model User {",
    'model User {\n  driftProbe String? @map("drift_probe")',
  );
  if (probe === original) {
    console.error("No se pudo preparar el esquema temporal de la prueba negativa (modelo User).");
    process.exit(1);
  }
  const probePath = join(tempDir, "schema.prisma");
  writeFileSync(probePath, probe, "utf8");
  const negative = diffToSchema(probePath);
  if (negative.error) {
    console.error(`No se pudo ejecutar la prueba negativa: ${negative.error.message}`);
    process.exit(1);
  }
  if (negative.status !== 2) {
    console.error(
      "La prueba negativa no detectó el campo artificial: la comprobación no protegería el esquema.",
    );
    const details = describeFailure(negative);
    if (details) console.error(details);
    process.exit(1);
  }
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}

console.log("Prisma sin drift: migraciones y schema.prisma coinciden (prueba negativa correcta).");

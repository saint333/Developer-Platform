import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { planModules } from "../modules.js";
import { buildDoctorReport, formatDoctorReport } from "./doctor.js";
import { LOCK_FILE, buildLock, serializeLock } from "./lock.js";

const created: string[] = [];

afterEach(() => {
  for (const dir of created.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

const CONFIG = `${JSON.stringify(
  { name: "demo", template: "app", modules: ["core"], tenancyMode: "multi" },
  null,
  2,
)}\n`;
const README = "# demo\n";
const MIGRATION = 'CREATE TABLE "Demo" ();\n';
const MIGRATION_NAME = "20260101000000_init";

function makeApp(options: { withLock?: boolean; lockModules?: string[] } = {}): string {
  const root = mkdtempSync(join(tmpdir(), "saint333-doctor-"));
  created.push(root);
  mkdirSync(join(root, "apps/api/prisma/migrations", MIGRATION_NAME), { recursive: true });
  writeFileSync(join(root, "apps/api/prisma/migrations", MIGRATION_NAME, "migration.sql"), MIGRATION);
  writeFileSync(join(root, "README.md"), README);
  writeFileSync(join(root, "platform.config.json"), CONFIG);
  if (options.withLock !== false) {
    const modules = options.lockModules ?? planModules(["core"], "multi").resolved;
    const { lock } = buildLock({
      generatedAt: "2026-12-09T10:00:00.000Z",
      template: "app",
      tenancyMode: "multi",
      modules: modules.map((id) => ({ id, version: "0.1.0" })),
      packages: { "@saint333/ui": "0.1.2" },
      migrations: [MIGRATION_NAME],
      schemaContent: "",
      files: [
        { path: "README.md", content: README },
        { path: "platform.config.json", content: CONFIG },
        {
          path: `apps/api/prisma/migrations/${MIGRATION_NAME}/migration.sql`,
          content: MIGRATION,
        },
      ],
    });
    writeFileSync(join(root, LOCK_FILE), serializeLock(lock));
  }
  return root;
}

describe("buildDoctorReport", () => {
  it("no reporta problemas en una aplicación íntegra", () => {
    const report = buildDoctorReport(makeApp());
    expect(report.metadata).toBe("ok");
    expect(report.problems).toEqual([]);
    expect(report.warnings).toEqual([]);
    expect(report.name).toBe("demo");
    expect(report.modules.length).toBeGreaterThan(0);
  });

  it("avisa de una aplicación sin línea base sin bloquearla", () => {
    const report = buildDoctorReport(makeApp({ withLock: false }));
    expect(report.metadata).toBe("missing");
    expect(report.problems).toEqual([]);
    expect(report.warnings.join(" ")).toMatch(/Sin línea base/);
  });

  it("detecta que el lock y la configuración no coinciden en los módulos", () => {
    const report = buildDoctorReport(makeApp({ lockModules: ["core"] }));
    expect(report.problems.join(" ")).toMatch(/no coinciden en los módulos/);
  });

  it("detecta una configuración inválida", () => {
    const root = makeApp({ withLock: false });
    writeFileSync(
      join(root, "platform.config.json"),
      `${JSON.stringify({ name: "demo", template: "app", modules: ["no-existe"], tenancyMode: "multi" })}\n`,
    );
    const report = buildDoctorReport(root);
    expect(report.name).toBeNull();
    expect(report.problems.length).toBeGreaterThan(0);
  });

  it("formatea el informe con el estado de metadatos", () => {
    const text = formatDoctorReport(buildDoctorReport(makeApp()));
    expect(text).toContain("Metadatos      OK");
    expect(text).toContain("Aplicación: demo");
  });
});

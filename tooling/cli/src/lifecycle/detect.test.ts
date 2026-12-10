import { mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { planModules } from "../modules.js";
import { findAppRoot, listProjectFiles, readApp } from "./detect.js";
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

function makeApp(options: { withLock?: boolean } = {}): string {
  const root = mkdtempSync(join(tmpdir(), "saint333-app-"));
  created.push(root);
  mkdirSync(join(root, "apps/api/prisma/migrations", MIGRATION_NAME), { recursive: true });
  writeFileSync(join(root, "apps/api/prisma/migrations", MIGRATION_NAME, "migration.sql"), MIGRATION);
  writeFileSync(join(root, "README.md"), README);
  writeFileSync(join(root, "platform.config.json"), CONFIG);
  if (options.withLock !== false) {
    const resolved = planModules(["core"], "multi").resolved;
    const { lock } = buildLock({
      generatedAt: "2026-12-09T10:00:00.000Z",
      template: "app",
      tenancyMode: "multi",
      modules: resolved.map((id) => ({ id, version: "0.1.0" })),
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

describe("findAppRoot", () => {
  it("encuentra la aplicación desde un subdirectorio", () => {
    const root = makeApp();
    expect(findAppRoot(join(root, "apps/api"))).toBe(root);
  });

  it("devuelve null si no hay platform.config.json", () => {
    const dir = mkdtempSync(join(tmpdir(), "saint333-vacio-"));
    created.push(dir);
    expect(findAppRoot(dir)).toBeNull();
  });
});

describe("listProjectFiles", () => {
  it("excluye dependencias, artefactos y secretos locales", () => {
    const root = makeApp();
    mkdirSync(join(root, "node_modules/pkg"), { recursive: true });
    writeFileSync(join(root, "node_modules/pkg/index.js"), "x");
    writeFileSync(join(root, ".env"), "SECRET=1\n");
    writeFileSync(join(root, ".env.example"), "SECRET=\n");
    writeFileSync(join(root, "pnpm-lock.yaml"), "lockfileVersion: 9\n");

    const files = listProjectFiles(root);
    expect(files).toContain(".env.example");
    expect(files).not.toContain(".env");
    expect(files).not.toContain("pnpm-lock.yaml");
    expect(files.some((file) => file.startsWith("node_modules/"))).toBe(false);
  });
});

describe("readApp", () => {
  it("lee una aplicación íntegra sin marcar nada", () => {
    const state = readApp(makeApp());
    expect(state.config?.name).toBe("demo");
    expect(state.config?.modules).toContain("auth");
    expect(state.lock).not.toBeNull();
    expect(state.modified).toEqual([]);
    expect(state.missing).toEqual([]);
    expect(state.untracked).toEqual([]);
    expect(state.pendingMigrations).toEqual([]);
  });

  it("detecta un archivo modificado por el desarrollador", () => {
    const root = makeApp();
    writeFileSync(join(root, "README.md"), "# demo personalizado\n");
    expect(readApp(root).modified).toEqual(["README.md"]);
  });

  it("detecta un archivo registrado que ya no existe", () => {
    const root = makeApp();
    unlinkSync(join(root, "README.md"));
    expect(readApp(root).missing).toEqual(["README.md"]);
  });

  it("detecta archivos nuevos y migraciones no declaradas", () => {
    const root = makeApp();
    writeFileSync(join(root, "notes.md"), "notas\n");
    mkdirSync(join(root, "apps/api/prisma/migrations/20260201000000_extra"), { recursive: true });
    writeFileSync(
      join(root, "apps/api/prisma/migrations/20260201000000_extra/migration.sql"),
      "CREATE TABLE extra ();\n",
    );

    const state = readApp(root);
    expect(state.untracked).toContain("notes.md");
    expect(state.untracked).toContain(
      "apps/api/prisma/migrations/20260201000000_extra/migration.sql",
    );
    expect(state.pendingMigrations).toEqual(["20260201000000_extra"]);
  });

  it("informa de una aplicación sin línea base", () => {
    const state = readApp(makeApp({ withLock: false }));
    expect(state.lock).toBeNull();
    expect(state.lockIssues).toEqual([]);
    expect(state.modified).toEqual([]);
  });

  it("informa de un lock inválido sin lanzar", () => {
    const root = makeApp();
    writeFileSync(join(root, LOCK_FILE), "{ roto");
    const state = readApp(root);
    expect(state.lock).toBeNull();
    expect(state.lockIssues.join(" ")).toMatch(/no es JSON válido/);
  });
});

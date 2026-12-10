import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { listProjectFiles } from "./detect.js";
import type { CollectedPlan, DiffEntry } from "./diff.js";
import { LOCK_FILE, buildLock, parsePlatformLock, serializeLock } from "./lock.js";
import { HISTORY_FILE, applyUpgrade } from "./upgrade.js";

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
const MIGRATION = "20260101000000_init";
const MIGRATION_SQL = 'CREATE TABLE "Demo" ();\n';

function makeApp(): string {
  const root = mkdtempSync(join(tmpdir(), "saint333-upgrade-"));
  created.push(root);
  mkdirSync(join(root, "apps/api/prisma/migrations", MIGRATION), { recursive: true });
  mkdirSync(join(root, "src"), { recursive: true });
  writeFileSync(join(root, "apps/api/prisma/migrations", MIGRATION, "migration.sql"), MIGRATION_SQL);
  writeFileSync(join(root, "apps/api/prisma/schema.prisma"), 'model Demo {\n  id String\n}\n');
  writeFileSync(join(root, "src/old.ts"), "export const old = 1;\n");
  writeFileSync(join(root, "README.md"), "# demo\n");
  writeFileSync(join(root, "platform.config.json"), CONFIG);

  const files = ["README.md", "platform.config.json", "src/old.ts", "apps/api/prisma/schema.prisma"].map(
    (path) => ({ path, content: readFileSync(join(root, path), "utf8") }),
  );
  files.push({
    path: `apps/api/prisma/migrations/${MIGRATION}/migration.sql`,
    content: MIGRATION_SQL,
  });
  const { lock, baseline } = buildLock({
    generatedAt: "2026-12-09T10:00:00.000Z",
    template: "app",
    tenancyMode: "multi",
    modules: [{ id: "auth", version: "0.1.0" }],
    packages: { "@saint333/ui": "0.1.2" },
    migrations: [MIGRATION],
    schemaContent: 'model Demo {\n  id String\n}\n',
    files,
  });
  writeFileSync(join(root, LOCK_FILE), serializeLock(lock));
  for (const blob of baseline) {
    mkdirSync(join(root, blob.path, ".."), { recursive: true });
    writeFileSync(join(root, blob.path), blob.content);
  }
  return root;
}

function planFor(
  root: string,
  input: {
    readonly entries: readonly DiffEntry[];
    readonly latest: Readonly<Record<string, string>>;
    readonly targetVersion?: string;
    readonly targetMigrations?: readonly string[];
  },
): CollectedPlan {
  const lock = parsePlatformLock(readFileSync(join(root, LOCK_FILE), "utf8"));
  return {
    targetVersion: input.targetVersion ?? "0.1.0",
    entries: input.entries,
    latest: new Map(Object.entries(input.latest)),
    config: { name: "demo", template: "app", modules: ["auth"], tenancyMode: "multi" },
    lock,
    targetLock: {
      ...lock,
      modules: { auth: { version: "0.2.0" } },
      packages: { "@saint333/ui": "0.2.0" },
      database: {
        ...lock.database,
        migrations: [...lock.database.migrations, ...(input.targetMigrations ?? [])],
      },
    },
  };
}

function snapshot(root: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const path of listProjectFiles(root).filter((file) => file !== LOCK_FILE)) {
    out[path] = readFileSync(join(root, path), "utf8");
  }
  return out;
}

describe("applyUpgrade", () => {
  it("aplica altas y bajas, y actualiza lock, línea base e historial", () => {
    const root = makeApp();
    const plan = planFor(root, {
      entries: [
        { path: "src/new.ts", kind: "apply" },
        { path: "src/old.ts", kind: "delete" },
      ],
      latest: { "src/new.ts": "export const nuevo = 2;\n" },
    });

    const result = applyUpgrade(root, plan);

    expect(result.outcome).toBe("applied");
    expect(readFileSync(join(root, "src/new.ts"), "utf8")).toBe("export const nuevo = 2;\n");
    expect(existsSync(join(root, "src/old.ts"))).toBe(false);
    expect(existsSync(join(result.backupDir ?? "", "src/old.ts"))).toBe(true);
    expect(existsSync(join(root, ".platform/journal.json"))).toBe(false);

    const lock = parsePlatformLock(readFileSync(join(root, LOCK_FILE), "utf8"));
    expect(lock.platform.version).toBe("0.1.0");
    expect(lock.files["src/new.ts"]).toBeDefined();
    expect(lock.files["src/old.ts"]).toBeUndefined();
    const blob = join(root, ".platform/baseline", lock.files["src/new.ts"]?.sha256 ?? "");
    expect(existsSync(blob)).toBe(true);
    expect(readFileSync(join(root, HISTORY_FILE), "utf8")).toContain("aplicados=1 eliminados=1");
  });

  it("no toca un conflicto y deja la versión de la plataforma al lado", () => {
    const root = makeApp();
    const plan = planFor(root, {
      entries: [{ path: "src/old.ts", kind: "conflict" }],
      latest: { "src/old.ts": "export const plataforma = 3;\n" },
    });

    const result = applyUpgrade(root, plan);

    expect(result.outcome).toBe("conflicts");
    expect(readFileSync(join(root, "src/old.ts"), "utf8")).toBe("export const old = 1;\n");
    expect(readFileSync(join(root, "src/old.ts.platform-new"), "utf8")).toBe(
      "export const plataforma = 3;\n",
    );
  });

  it("restaura el árbol si la escritura falla a mitad", () => {
    const root = makeApp();
    const before = snapshot(root);
    const plan = planFor(root, {
      entries: [
        { path: "src/old.ts", kind: "apply" },
        { path: "README.md", kind: "apply" },
      ],
      latest: { "src/old.ts": "export const viejo = 1;\n", "README.md": "# demo v2\n" },
    });

    let calls = 0;
    const result = applyUpgrade(root, plan, {
      write: (base, path, content) => {
        calls += 1;
        if (calls === 2) {
          throw new Error("disco lleno");
        }
        writeFileSync(join(base, path), content);
      },
    });

    expect(result.outcome).toBe("rolled-back");
    expect(snapshot(root)).toEqual(before);
    expect(existsSync(join(root, ".platform/journal.json"))).toBe(false);
  });

  it("rechaza un salto de versión mayor sin escribir", () => {
    const root = makeApp();
    const before = snapshot(root);
    const plan = planFor(root, {
      targetVersion: "1.0.0",
      entries: [{ path: "src/old.ts", kind: "apply" }],
      latest: { "src/old.ts": "export const x = 1;\n" },
    });

    const result = applyUpgrade(root, plan);

    expect(result.outcome).toBe("incompatible");
    expect(snapshot(root)).toEqual(before);
  });

  it("anota las migraciones pendientes y falla con código de migración", () => {
    const root = makeApp();
    const plan = planFor(root, {
      entries: [{ path: "src/old.ts", kind: "apply" }],
      latest: { "src/old.ts": "export const x = 1;\n" },
      targetMigrations: ["20260202000000_add_demo"],
    });

    const pending = applyUpgrade(root, plan);
    expect(pending.pendingMigrations).toEqual(["20260202000000_add_demo"]);
    expect(pending.migrated).toBe(false);
    expect(pending.message).toMatch(/--migrate/);

    const failed = applyUpgrade(root, plan, {
      migrate: true,
      runMigrations: () => {
        throw new Error("no conecta");
      },
    });
    expect(failed.outcome).toBe("migration-failed");
    expect(failed.migrated).toBe(false);
  });

  it("no hace nada si no hay cambios", () => {
    const root = makeApp();
    const result = applyUpgrade(root, planFor(root, { entries: [], latest: {} }));
    expect(result.outcome).toBe("up-to-date");
    expect(result.backupDir).toBeNull();
  });
});

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { listProjectFiles } from "./detect.js";
import type { CollectedPlan, DiffEntry } from "./diff.js";
import { sha256 } from "./hash.js";
import { JOURNAL_FILE } from "./journal.js";
import { LOCK_FILE, buildLock, parsePlatformLock, serializeLock } from "./lock.js";
import { PROJECT_LOCK_FILE } from "./project-lock.js";
import { HISTORY_FILE, applyUpgrade, recoverInterruptedUpgrade } from "./upgrade.js";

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
    readonly migrationSql?: Readonly<Record<string, string>>;
  },
): CollectedPlan {
  const lock = parsePlatformLock(readFileSync(join(root, LOCK_FILE), "utf8"));
  const latest = new Map(Object.entries(input.latest));
  for (const name of input.targetMigrations ?? []) {
    latest.set(
      `apps/api/prisma/migrations/${name}/migration.sql`,
      input.migrationSql?.[name] ?? 'ALTER TABLE "Demo" ADD COLUMN "x" INTEGER;\n',
    );
  }
  return {
    targetVersion: input.targetVersion ?? "0.1.0",
    entries: input.entries,
    latest,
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
    preservedMigrations: [],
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

  it("guarda como ancestro la versión de la plataforma, no la modificación local (F4/F6)", () => {
    const root = makeApp();
    writeFileSync(join(root, "src/old.ts"), "export const tocado = 9;\n");
    const target = "export const plataforma = 3;\n";
    const plan = planFor(root, {
      entries: [{ path: "src/old.ts", kind: "keep-local" }],
      latest: { "src/old.ts": target },
    });

    applyUpgrade(root, plan);

    // El archivo local no se toca y el siguiente merge compara contra el contenido del destino.
    expect(readFileSync(join(root, "src/old.ts"), "utf8")).toBe("export const tocado = 9;\n");
    const lock = parsePlatformLock(readFileSync(join(root, LOCK_FILE), "utf8"));
    expect(lock.files["src/old.ts"]?.sha256).toBe(sha256(target));
    expect(readFileSync(join(root, ".platform/baseline", sha256(target)), "utf8")).toBe(target);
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

  it("rechaza un salto de versión mayor sin escribir ni contar archivos (F11)", () => {
    const root = makeApp();
    const before = snapshot(root);
    const plan = planFor(root, {
      targetVersion: "1.0.0",
      entries: [{ path: "src/old.ts", kind: "apply" }],
      latest: { "src/old.ts": "export const x = 1;\n" },
    });

    const result = applyUpgrade(root, plan);

    expect(result.outcome).toBe("incompatible");
    expect(result.applied).toEqual([]);
    expect(result.deleted).toEqual([]);
    expect(snapshot(root)).toEqual(before);
  });

  it("bloquea una migración destructiva sin copia de seguridad (F5)", () => {
    const root = makeApp();
    const before = snapshot(root);
    const plan = planFor(root, {
      entries: [{ path: "src/old.ts", kind: "apply" }],
      latest: { "src/old.ts": "export const x = 1;\n" },
      targetMigrations: ["20260202000000_drop_demo"],
      migrationSql: {
        "20260202000000_drop_demo": 'DROP TABLE "Demo";\n',
      },
    });

    let ran = false;
    const result = applyUpgrade(root, plan, {
      migrate: true,
      runMigrations: () => {
        ran = true;
      },
    });

    expect(result.outcome).toBe("destructive-blocked");
    expect(ran).toBe(false);
    expect(snapshot(root)).toEqual(before);
    expect(result.message).toContain("--backup");
  });

  it("acepta una migración destructiva con copia de seguridad existente (F5)", () => {
    const root = makeApp();
    const backup = join(root, "copia.sql");
    writeFileSync(backup, "-- PostgreSQL database dump\nCREATE TABLE \"Demo\" ();\n");
    const plan = planFor(root, {
      entries: [{ path: "src/old.ts", kind: "apply" }],
      latest: { "src/old.ts": "export const x = 1;\n" },
      targetMigrations: ["20260202000000_drop_demo"],
      migrationSql: { "20260202000000_drop_demo": 'DROP TABLE "Demo";\n' },
    });

    const result = applyUpgrade(root, plan, {
      migrate: true,
      backup,
      verifyBackup: () => ({
        ok: true,
        format: "plain-sql",
        restoreVerified: true,
        detail: "restauración comprobada en base temporal",
      }),
      runMigrations: () => undefined,
      runSchemaCheck: () => undefined,
    });

    expect(result.outcome).toBe("applied");
    expect(result.migrated).toBe(true);
    expect(result.warnings.join(" ")).toContain("destructivas autorizadas");
  });

  it("no autoriza una copia legible sin restauración verificada (AUD-005)", () => {
    const root = makeApp();
    const backup = join(root, "copia.sql");
    writeFileSync(backup, "-- PostgreSQL database dump\nCREATE TABLE \"Demo\" ();\n");
    const plan = planFor(root, {
      entries: [{ path: "src/old.ts", kind: "apply" }],
      latest: { "src/old.ts": "export const x = 1;\n" },
      targetMigrations: ["20260202000000_drop_demo"],
      migrationSql: { "20260202000000_drop_demo": 'DROP TABLE "Demo";\n' },
    });
    const before = snapshot(root);

    const blocked = applyUpgrade(root, plan, {
      migrate: true,
      backup,
      verifyBackup: () => ({
        ok: true,
        format: "plain-sql",
        restoreVerified: false,
        detail: "SQL plano reconocido, sin restauración real",
      }),
      runMigrations: () => undefined,
    });
    expect(blocked.outcome).toBe("destructive-blocked");
    expect(blocked.message).toContain("no se verificó una restauración");
    expect(snapshot(root)).toEqual(before);

    // Sin DATABASE_URL ni herramientas no se puede restaurar: la copia legible no basta.
    const withoutDatabase = applyUpgrade(root, plan, {
      migrate: true,
      backup,
      databaseUrl: "",
      runMigrations: () => undefined,
    });
    expect(withoutDatabase.outcome).toBe("destructive-blocked");
    expect(withoutDatabase.message).toContain("DATABASE_URL");
    expect(snapshot(root)).toEqual(before);

    const explicit = applyUpgrade(root, plan, {
      migrate: true,
      backup,
      allowDestructive: true,
      verifyBackup: () => ({
        ok: true,
        format: "plain-sql",
        restoreVerified: false,
        detail: "SQL plano reconocido, sin restauración real",
      }),
      runMigrations: () => undefined,
      runSchemaCheck: () => undefined,
    });
    expect(explicit.outcome).toBe("applied");
    expect(explicit.warnings.join(" ")).toContain("--allow-destructive");
  });

  it("no declara éxito si la base no coincide con el esquema", () => {
    const root = makeApp();
    const plan = planFor(root, {
      entries: [{ path: "src/old.ts", kind: "apply" }],
      latest: { "src/old.ts": "export const x = 1;\n" },
      targetMigrations: ["20260202000000_add_demo"],
    });

    const result = applyUpgrade(root, plan, {
      migrate: true,
      runMigrations: () => undefined,
      runSchemaCheck: () => {
        throw new Error("la base no coincide");
      },
    });

    expect(result.outcome).toBe("migration-failed");
    expect(result.message).toContain("no coincide con el esquema");
  });

  it("regenera el cliente Prisma cuando hay dependencias instaladas (F2)", () => {
    const root = makeApp();
    mkdirSync(join(root, "node_modules"), { recursive: true });
    const plan = planFor(root, {
      entries: [{ path: "src/old.ts", kind: "apply" }],
      latest: { "src/old.ts": "export const x = 1;\n" },
      targetMigrations: ["20260202000000_add_demo"],
    });

    let generated = 0;
    const result = applyUpgrade(root, plan, {
      migrate: true,
      runMigrations: () => undefined,
      runSchemaCheck: () => undefined,
      runGenerate: () => {
        generated += 1;
      },
    });

    expect(result.outcome).toBe("applied");
    expect(generated).toBe(1);
    expect(result.warnings.join(" ")).toContain("Cliente Prisma regenerado");
  });

  it("avisa si no hay dependencias y no puede regenerar Prisma", () => {
    const root = makeApp();
    const plan = planFor(root, {
      entries: [{ path: "src/old.ts", kind: "apply" }],
      latest: { "src/old.ts": "export const x = 1;\n" },
      targetMigrations: ["20260202000000_add_demo"],
    });

    const result = applyUpgrade(root, plan);
    expect(result.outcome).toBe("applied");
    expect(result.warnings.join(" ")).toContain("pnpm install");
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
    // El lock no declara aplicada una migración que no se ejecutó.
    const lockAfterPending = parsePlatformLock(readFileSync(join(root, LOCK_FILE), "utf8"));
    expect(lockAfterPending.database.migrations).toEqual([MIGRATION]);

    const failed = applyUpgrade(root, plan, {
      migrate: true,
      runMigrations: () => {
        throw new Error("no conecta");
      },
    });
    expect(failed.outcome).toBe("migration-failed");
    expect(failed.migrated).toBe(false);
    expect(existsSync(join(root, JOURNAL_FILE))).toBe(true);
    expect(parsePlatformLock(readFileSync(join(root, LOCK_FILE), "utf8")).database.migrations).toEqual([
      MIGRATION,
    ]);

    const blocked = applyUpgrade(root, plan, { migrate: true });
    expect(blocked.outcome).toBe("pending-recovery");
    expect(blocked.applied).toEqual([]);
  });

  it("distingue una migración pendiente del lock y la aplica al reintentar con --migrate (AUD-001)", () => {
    const root = makeApp();
    const targetMigration = "20260202000000_add_demo";
    let appliedInDatabase = [MIGRATION];
    const readState = () => ({
      known: true,
      applied: appliedInDatabase,
      pending: [targetMigration].filter((name) => !appliedInDatabase.includes(name)),
      error: null,
    });
    const plan = planFor(root, {
      entries: [{ path: "src/old.ts", kind: "apply" }],
      latest: { "src/old.ts": "export const x = 1;\n" },
      targetMigrations: [targetMigration],
    });

    const first = applyUpgrade(root, plan, { readMigrationState: readState });
    expect(first.pendingMigrations).toEqual([targetMigration]);
    expect(first.migrated).toBe(false);
    const lockAfterFirst = parsePlatformLock(readFileSync(join(root, LOCK_FILE), "utf8"));
    expect(lockAfterFirst.database.migrations).toEqual([MIGRATION]);

    let ran = 0;
    const second = applyUpgrade(root, plan, {
      migrate: true,
      readMigrationState: readState,
      runMigrations: () => {
        ran += 1;
        appliedInDatabase = [...appliedInDatabase, targetMigration];
      },
      runSchemaCheck: () => undefined,
    });

    expect(ran).toBe(1);
    expect(second.outcome).toBe("applied");
    expect(second.pendingMigrations).toEqual([targetMigration]);
    expect(second.migrated).toBe(true);
    const lockAfterSecond = parsePlatformLock(readFileSync(join(root, LOCK_FILE), "utf8"));
    expect(lockAfterSecond.database.migrations).toEqual([MIGRATION, targetMigration]);

    const third = applyUpgrade(
      root,
      planFor(root, { entries: [], latest: {}, targetMigrations: [] }),
      { readMigrationState: readState },
    );
    expect(third.outcome).toBe("up-to-date");
  });

  it("no inicia una actualización si otra mantiene el lock (AUD-003)", () => {
    const root = makeApp();
    mkdirSync(join(root, ".platform"), { recursive: true });
    writeFileSync(
      join(root, PROJECT_LOCK_FILE),
      `${JSON.stringify({
        schemaVersion: 1,
        pid: process.pid,
        host: "test-host",
        createdAt: new Date().toISOString(),
        root,
        operationId: "other-operation",
        generatorVersion: "0.0.0",
      })}\n`,
    );
    const before = snapshot(root);
    const plan = planFor(root, {
      entries: [{ path: "src/old.ts", kind: "apply" }],
      latest: { "src/old.ts": "export const x = 1;\n" },
    });

    const result = applyUpgrade(root, plan);

    expect(result.outcome).toBe("locked");
    expect(snapshot(root)).toEqual(before);
  });

  it("detecta un journal pendiente y restaura archivos antes de migrar (AUD-002/AUD-003)", () => {
    const root = makeApp();
    const backup = ".platform/backup/interrupted";
    mkdirSync(join(root, backup, "src"), { recursive: true });
    writeFileSync(join(root, backup, "src/old.ts"), "export const old = 1;\n");
    writeFileSync(join(root, "src/old.ts"), "export const new = 2;\n");
    mkdirSync(join(root, ".platform"), { recursive: true });
    writeFileSync(
      join(root, JOURNAL_FILE),
      `${JSON.stringify({
        schemaVersion: 2,
        operationId: "interrupted",
        fromVersion: "0.1.0",
        toVersion: "0.2.0",
        phase: "files-applied",
        backup,
        entries: [{ path: "src/old.ts", existed: true }],
        pendingMigrations: [],
        error: null,
        updatedAt: new Date().toISOString(),
      })}\n`,
    );

    const blocked = applyUpgrade(root, planFor(root, { entries: [], latest: {} }));
    expect(blocked.outcome).toBe("pending-recovery");

    const recovery = recoverInterruptedUpgrade(root);
    expect(recovery.status).toBe("files-restored");
    expect(readFileSync(join(root, "src/old.ts"), "utf8")).toBe("export const old = 1;\n");
    expect(existsSync(join(root, JOURNAL_FILE))).toBe(false);
  });

  it("no revierte archivos si la base pudo migrar (recuperación manual)", () => {
    const root = makeApp();
    mkdirSync(join(root, ".platform"), { recursive: true });
    writeFileSync(
      join(root, JOURNAL_FILE),
      `${JSON.stringify({
        schemaVersion: 2,
        operationId: "migration-failed",
        fromVersion: "0.1.0",
        toVersion: "0.2.0",
        phase: "migration-failed",
        backup: ".platform/backup/interrupted",
        entries: [{ path: "src/old.ts", existed: true }],
        pendingMigrations: ["20260202000000_add_demo"],
        error: "P3018",
        updatedAt: new Date().toISOString(),
      })}\n`,
    );
    writeFileSync(join(root, "src/old.ts"), "export const migrated = 3;\n");

    const recovery = recoverInterruptedUpgrade(root);

    expect(recovery.status).toBe("manual-required");
    expect(readFileSync(join(root, "src/old.ts"), "utf8")).toBe("export const migrated = 3;\n");
    expect(existsSync(join(root, JOURNAL_FILE))).toBe(true);
  });

  it("no hace nada si no hay cambios", () => {
    const root = makeApp();
    const result = applyUpgrade(root, planFor(root, { entries: [], latest: {} }));
    expect(result.outcome).toBe("up-to-date");
    expect(result.backupDir).toBeNull();
  });
});

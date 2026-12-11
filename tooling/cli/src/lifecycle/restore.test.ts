import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { CommandResult, CommandRunner } from "./restore.js";
import { parseDatabaseUrl, verifyBackupByRestore } from "./restore.js";

const created: string[] = [];

afterEach(() => {
  for (const dir of created.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function makeDir(): string {
  const root = mkdtempSync(join(tmpdir(), "saint333-restore-"));
  created.push(root);
  return root;
}

function ok(stdout = ""): CommandResult {
  return { status: 0, stdout, stderr: "", error: null };
}

function fail(stderr: string): CommandResult {
  return { status: 1, stdout: "", stderr, error: null };
}

interface Simulator {
  readonly commands: string[];
  readonly runner: CommandRunner;
  readonly sql: string[];
}

interface SimulatorOptions {
  readonly tools?: boolean;
  readonly docker?: boolean;
  readonly listOk?: boolean;
  readonly restoreFails?: boolean;
  readonly createFails?: string | null;
  readonly tables?: number;
  readonly migrations?: number;
  readonly dropFails?: boolean;
  readonly onRestore?: () => void;
}

/** Simula el servidor PostgreSQL y las herramientas locales sin tocar una base real. */
function simulator(options: SimulatorOptions = {}): Simulator {
  const commands: string[] = [];
  const sql: string[] = [];
  const tools = options.tools ?? true;
  const docker = options.docker ?? false;
  const runner: CommandRunner = {
    run(command, args) {
      const joined = [command, ...args].join(" ");
      commands.push(joined);
      if (command === "pg_restore" && args[0] === "--version") {
        return tools ? ok("pg_restore (PostgreSQL) 17.0") : { ...fail(""), error: "spawnSync pg_restore ENOENT" };
      }
      if (command === "psql" && args[0] === "--version") {
        return tools ? ok("psql (PostgreSQL) 17.0") : { ...fail(""), error: "spawnSync psql ENOENT" };
      }
      if (command === "docker" && args[0] === "info") {
        return docker ? ok("Server Version: 29.2.1") : fail("cannot connect to the Docker daemon");
      }
      if (command === "pg_restore" && args[0] === "--list") {
        return options.listOk === false ? fail("input file does not appear to be a valid archive") : ok("; archive TOC");
      }
      const query = args.find((arg) => arg.startsWith("SELECT "));
      if (query?.includes("information_schema.tables")) {
        return ok(`${String(options.tables ?? 12)}\n`);
      }
      if (query?.includes("_prisma_migrations")) {
        return ok(`${String(options.migrations ?? 3)}\n`);
      }
      if (args.some((arg) => arg.startsWith("CREATE DATABASE"))) {
        sql.push(joined);
        return options.createFails ? fail(options.createFails) : ok("CREATE DATABASE");
      }
      if (args.some((arg) => arg.startsWith("DROP DATABASE"))) {
        sql.push(joined);
        return options.dropFails ? fail("database is being accessed by other users") : ok("DROP DATABASE");
      }
      if (command === "pg_restore" && args.includes("--exit-on-error")) {
        options.onRestore?.();
        return options.restoreFails ? fail("pg_restore: error: could not execute query") : ok();
      }
      if (command === "psql" && args.includes("-f")) {
        options.onRestore?.();
        return options.restoreFails ? fail("psql: error: syntax error") : ok();
      }
      return ok();
    },
  };
  return { commands, runner, sql };
}

const DATABASE_URL = "postgresql://app:secret@localhost:5432/saint333_app?schema=public";

function customBackup(): string {
  const path = join(makeDir(), "backup.dump");
  writeFileSync(path, Buffer.concat([Buffer.from("PGDMP", "latin1"), Buffer.from([1, 2, 3])]));
  return path;
}

function plainBackup(content = "-- PostgreSQL dump\nCREATE TABLE demo (id text);\n"): string {
  const path = join(makeDir(), "backup.sql");
  writeFileSync(path, content);
  return path;
}

describe("parseDatabaseUrl", () => {
  it("deriva la URL de mantenimiento y quita el schema", () => {
    const target = parseDatabaseUrl(DATABASE_URL);
    expect(target?.database).toBe("saint333_app");
    expect(target?.maintenanceUrl).toBe("postgresql://app:secret@localhost:5432/postgres");
    expect(target?.url).not.toContain("schema");
  });

  it("rechaza URLs que no son PostgreSQL", () => {
    expect(parseDatabaseUrl("mysql://user@localhost/db")).toBeNull();
    expect(parseDatabaseUrl("no-es-una-url")).toBeNull();
  });
});

describe("verifyBackupByRestore", () => {
  it("restaura un backup custom, valida tablas y migraciones y elimina la base temporal", () => {
    const sim = simulator({ tables: 17, migrations: 4 });
    const result = verifyBackupByRestore(customBackup(), {
      databaseUrl: DATABASE_URL,
      runner: sim.runner,
      backend: "native",
      databaseName: "saint333_verify_test",
      expectedMigrations: 3,
    });

    expect(result.ok).toBe(true);
    expect(result.restoreVerified).toBe(true);
    expect(result.evidence?.tables).toBe(17);
    expect(result.evidence?.migrations).toBe(4);
    expect(result.evidence?.cleanedUp).toBe(true);
    expect(sim.sql[0]).toContain('CREATE DATABASE "saint333_verify_test"');
    expect(sim.sql.at(-1)).toContain('DROP DATABASE IF EXISTS "saint333_verify_test"');
    expect(sim.sql.at(-1)).toContain("WITH (FORCE)");
    expect(sim.commands.some((line) => line.startsWith("pg_restore") && line.includes("--exit-on-error"))).toBe(true);
  });

  it("rechaza un backup custom corrupto sin crear ninguna base", () => {
    const sim = simulator({ listOk: false });
    const result = verifyBackupByRestore(customBackup(), {
      databaseUrl: DATABASE_URL,
      runner: sim.runner,
      backend: "native",
    });

    expect(result.ok).toBe(false);
    expect(result.restoreVerified).toBe(false);
    expect(sim.commands.some((line) => line.includes("CREATE DATABASE"))).toBe(false);
  });

  it("restaura SQL plano con psql -f", () => {
    const sim = simulator({ tables: 5, migrations: 2 });
    const result = verifyBackupByRestore(plainBackup(), {
      databaseUrl: DATABASE_URL,
      runner: sim.runner,
      backend: "native",
    });

    expect(result.format).toBe("plain-sql");
    expect(result.restoreVerified).toBe(true);
    expect(sim.commands.some((line) => line.startsWith("psql") && line.includes("ON_ERROR_STOP=1") && line.includes("-f"))).toBe(true);
  });

  it("falla si SQL plano no se puede ejecutar y limpia la base temporal", () => {
    const sim = simulator({ restoreFails: true });
    const result = verifyBackupByRestore(plainBackup(), {
      databaseUrl: DATABASE_URL,
      runner: sim.runner,
      backend: "native",
      databaseName: "saint333_verify_sqlfail",
    });

    expect(result.ok).toBe(false);
    expect(result.evidence?.cleanedUp).toBe(true);
    expect(result.detail).toMatch(/restauración/);
  });

  it("rechaza un backup vacío sin tocar la base de datos", () => {
    const path = join(makeDir(), "empty.dump");
    writeFileSync(path, "");
    const sim = simulator();
    const result = verifyBackupByRestore(path, {
      databaseUrl: DATABASE_URL,
      runner: sim.runner,
      backend: "native",
    });

    expect(result.ok).toBe(false);
    expect(sim.commands).toHaveLength(0);
  });

  it("no restaura sobre la base original de la aplicación", () => {
    const sim = simulator();
    const result = verifyBackupByRestore(customBackup(), {
      databaseUrl: DATABASE_URL,
      runner: sim.runner,
      backend: "native",
      databaseName: "saint333_app",
    });

    expect(result.ok).toBe(true);
    expect(result.restoreVerified).toBe(false);
    expect(result.detail).toMatch(/coincide/);
    expect(sim.sql).toHaveLength(0);
  });

  it("bloquea si no hay herramientas nativas ni Docker", () => {
    const sim = simulator({ tools: false, docker: false });
    const result = verifyBackupByRestore(customBackup(), {
      databaseUrl: DATABASE_URL,
      runner: sim.runner,
      backend: "auto",
    });

    expect(result.restoreVerified).toBe(false);
    expect(result.detail).toMatch(/pg_restore\/psql ni Docker/);
  });

  it("bloquea si falta la URL de base de datos", () => {
    const sim = simulator();
    const result = verifyBackupByRestore(customBackup(), {
      runner: sim.runner,
      backend: "native",
    });

    expect(result.restoreVerified).toBe(false);
    expect(result.detail).toMatch(/DATABASE_URL/);
  });

  it("falla de forma segura si no puede crear la base temporal", () => {
    const sim = simulator({ createFails: "FATAL: password authentication failed" });
    const result = verifyBackupByRestore(customBackup(), {
      databaseUrl: DATABASE_URL,
      runner: sim.runner,
      backend: "native",
      databaseName: "saint333_verify_create",
    });

    expect(result.ok).toBe(true);
    expect(result.restoreVerified).toBe(false);
    expect(result.detail).toMatch(/no se pudo crear/i);
    expect(sim.sql.some((line) => line.includes("DROP DATABASE"))).toBe(false);
  });

  it("restaura con Docker cuando no hay cliente nativo y traduce localhost", () => {
    const sim = simulator({ tools: false, docker: true, tables: 9, migrations: 6 });
    const result = verifyBackupByRestore(customBackup(), {
      databaseUrl: DATABASE_URL,
      runner: sim.runner,
      backend: "auto",
    });

    expect(result.restoreVerified).toBe(true);
    expect(result.evidence?.backend).toBe("docker");
    expect(sim.commands.some((line) => line.includes("host.docker.internal:5432/postgres"))).toBe(true);
    expect(sim.commands.some((line) => line.includes("host.docker.internal:5432/saint333_verify_"))).toBe(true);
    expect(sim.commands.some((line) => line.includes("postgres:17-alpine"))).toBe(true);
  });

  it("informa de la limpieza fallida sin ocultar la verificación", () => {
    const sim = simulator({ dropFails: true });
    const result = verifyBackupByRestore(customBackup(), {
      databaseUrl: DATABASE_URL,
      runner: sim.runner,
      backend: "native",
      databaseName: "saint333_verify_dropfail",
    });

    expect(result.restoreVerified).toBe(true);
    expect(result.evidence?.cleanedUp).toBe(false);
    expect(result.evidence?.cleanupError).toMatch(/being accessed/);
  });

  it("falla si la copia no contiene las migraciones esperadas", () => {
    const sim = simulator({ tables: 4, migrations: 1 });
    const result = verifyBackupByRestore(customBackup(), {
      databaseUrl: DATABASE_URL,
      runner: sim.runner,
      backend: "native",
      expectedMigrations: 3,
    });

    expect(result.ok).toBe(false);
    expect(result.detail).toMatch(/se esperaban al menos 3/);
    expect(result.evidence?.cleanedUp).toBe(true);
  });
});

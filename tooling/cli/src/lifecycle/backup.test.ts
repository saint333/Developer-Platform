import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { validateBackup } from "./backup.js";

const created: string[] = [];

afterEach(() => {
  for (const dir of created.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function makeDir(): string {
  const root = mkdtempSync(join(tmpdir(), "saint333-backup-"));
  created.push(root);
  return root;
}

const listOk = { ok: true, error: null };
const listFail = { ok: false, error: "formato corrupto" };

describe("validateBackup", () => {
  it("rechaza un archivo vacío", () => {
    const root = makeDir();
    const path = join(root, "empty.dump");
    writeFileSync(path, "");
    expect(validateBackup(path).ok).toBe(false);
    expect(validateBackup(path).detail).toMatch(/vacía/);
  });

  it("rechaza un archivo que solo tiene tamaño", () => {
    const root = makeDir();
    const path = join(root, "fake.dump");
    writeFileSync(path, "dump");
    expect(validateBackup(path).ok).toBe(false);
    expect(validateBackup(path).format).toBe("unknown");
  });

  it("acepta SQL plano legible pero no afirma que se restauró", () => {
    const root = makeDir();
    const path = join(root, "backup.sql");
    writeFileSync(path, "-- PostgreSQL database dump\nCREATE TABLE demo (id text);\n");
    const result = validateBackup(path);
    expect(result.ok).toBe(true);
    expect(result.format).toBe("plain-sql");
    expect(result.restoreVerified).toBe(false);
  });

  it("verifica el índice de un backup custom con pg_restore", () => {
    const root = makeDir();
    const path = join(root, "backup.dump");
    writeFileSync(path, Buffer.concat([Buffer.from("PGDMP", "latin1"), Buffer.from([1, 2, 3])]));

    expect(validateBackup(path, { runList: () => listOk }).restoreVerified).toBe(true);
    const failed = validateBackup(path, { runList: () => listFail });
    expect(failed.ok).toBe(false);
    expect(failed.detail).toMatch(/índice/);
  });

  it("rechaza un backup custom sin pg_restore disponible", () => {
    const root = makeDir();
    const path = join(root, "backup.dump");
    writeFileSync(path, Buffer.from("PGDMP", "latin1"));
    expect(validateBackup(path).ok).toBe(false);
  });

  it("acepta un directorio de pg_dump con toc.dat e índice legible", () => {
    const root = makeDir();
    const path = join(root, "backup.dir");
    mkdirSync(path);
    writeFileSync(join(path, "toc.dat"), "toc");
    expect(validateBackup(path, { runList: () => listOk }).format).toBe("directory");
    expect(validateBackup(path, { runList: () => listFail }).ok).toBe(false);
  });
});

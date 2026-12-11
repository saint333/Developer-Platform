import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  PROJECT_LOCK_FILE,
  ProjectLockError,
  acquireProjectLock,
  type ProjectLockInfo,
} from "./project-lock.js";

const created: string[] = [];

afterEach(() => {
  for (const dir of created.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function makeRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "saint333-lock-"));
  created.push(root);
  return root;
}

function writeLock(root: string, info: ProjectLockInfo): void {
  mkdirSync(join(root, ".platform"), { recursive: true });
  writeFileSync(join(root, PROJECT_LOCK_FILE), `${JSON.stringify(info)}\n`);
}

describe("acquireProjectLock", () => {
  it("impide dos actualizaciones simultáneas y libera solo el lock propio", () => {
    const root = makeRoot();
    const first = acquireProjectLock(root, { pid: 111, host: "host-a" });
    expect(() =>
      acquireProjectLock(root, { pid: 222, host: "host-a", isProcessAlive: () => true }),
    ).toThrow(ProjectLockError);

    first.release();
    const second = acquireProjectLock(root, { pid: 333, host: "host-a" });
    second.release();
  });

  it("no retira un lock de otro host", () => {
    const root = makeRoot();
    writeLock(root, {
      schemaVersion: 1,
      pid: 111,
      host: "otro-host",
      createdAt: new Date().toISOString(),
      root,
      operationId: "op",
      generatorVersion: "0.0.0",
    });

    expect(() => acquireProjectLock(root, { pid: 222, host: "host-local" })).toThrow(
      /No se retira automáticamente/,
    );
  });

  it("retira un lock obsoleto del mismo host e informa", () => {
    const root = makeRoot();
    writeLock(root, {
      schemaVersion: 1,
      pid: 999_999,
      host: "host-local",
      createdAt: new Date().toISOString(),
      root,
      operationId: "stale",
      generatorVersion: "0.0.0",
    });

    const acquired = acquireProjectLock(root, {
      pid: 222,
      host: "host-local",
      isProcessAlive: () => false,
    });

    expect(acquired.removedStale).toBe(true);
    const stored = JSON.parse(readFileSync(join(root, PROJECT_LOCK_FILE), "utf8")) as {
      operationId: string;
    };
    expect(stored.operationId).toBe(acquired.info.operationId);
    acquired.release();
  });

  it("rechaza un lock corrupto sin borrarlo", () => {
    const root = makeRoot();
    mkdirSync(join(root, ".platform"), { recursive: true });
    writeFileSync(join(root, PROJECT_LOCK_FILE), "no-json");

    expect(() => acquireProjectLock(root)).toThrow(/no se puede interpretar/);
    expect(readFileSync(join(root, PROJECT_LOCK_FILE), "utf8")).toBe("no-json");
  });
});

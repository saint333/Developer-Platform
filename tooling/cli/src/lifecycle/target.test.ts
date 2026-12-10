import { execSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { listTargetTags, materializeTarget } from "./target.js";

const created: string[] = [];

afterEach(() => {
  for (const dir of created.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function gitRepo(tags: readonly string[]): string {
  const root = mkdtempSync(join(tmpdir(), "saint333-repo-"));
  created.push(root);
  const git = (args: string): void => {
    execSync(
      `git -c user.email=test@example.com -c user.name=test -c commit.gpgsign=false ${args}`,
      { cwd: root, stdio: ["ignore", "ignore", "pipe"] },
    );
  };
  git("init -q");
  mkdirSync(join(root, "tooling"), { recursive: true });
  writeFileSync(join(root, "tooling/marcador.txt"), "contenido de la versión\n");
  git("add .");
  git("commit -qm inicial");
  for (const tag of tags) {
    git(`tag ${tag}`);
  }
  return root;
}

describe("listTargetTags", () => {
  it("solo devuelve etiquetas de plataforma, en orden de versión", () => {
    const repo = gitRepo(["platform-v0.2.0", "platform-v0.1.0", "otra-v9.9.9"]);
    expect(listTargetTags(repo)).toEqual(["platform-v0.1.0", "platform-v0.2.0"]);
  });
});

describe("materializeTarget", () => {
  it("extrae el árbol de la etiqueta más reciente", () => {
    const repo = gitRepo(["platform-v0.1.0"]);
    const target = materializeTarget({ repoRoot: repo });
    try {
      expect(target.version).toBe("0.1.0");
      expect(existsSync(join(target.root, "tooling/marcador.txt"))).toBe(true);
      // `git archive` respeta el fin de línea del sistema, igual que un checkout real.
      const content = readFileSync(join(target.root, "tooling/marcador.txt"), "utf8").replace(
        /\r\n/g,
        "\n",
      );
      expect(content).toBe("contenido de la versión\n");
    } finally {
      target.cleanup();
    }
    expect(existsSync(target.root)).toBe(false);
  });

  it("acepta una versión concreta", () => {
    const repo = gitRepo(["platform-v0.1.0", "platform-v0.2.0"]);
    const target = materializeTarget({ repoRoot: repo, version: "0.1.0" });
    try {
      expect(target.tag).toBe("platform-v0.1.0");
    } finally {
      target.cleanup();
    }
  });

  it("falla sin etiquetas de plataforma", () => {
    const repo = gitRepo([]);
    expect(() => materializeTarget({ repoRoot: repo })).toThrow(/No hay ninguna etiqueta/);
  });

  it("falla si la versión pedida no existe", () => {
    const repo = gitRepo(["platform-v0.1.0"]);
    expect(() => materializeTarget({ repoRoot: repo, version: "0.9.0" })).toThrow(
      /no existe/,
    );
  });

  it("rechaza una versión con formato inválido", () => {
    const repo = gitRepo(["platform-v0.1.0"]);
    expect(() => materializeTarget({ repoRoot: repo, version: "0.1" })).toThrow(
      /Versión destino inválida/,
    );
  });
});

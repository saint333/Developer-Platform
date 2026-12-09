import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test } from "node:test";

import { fixDirectory, fixFile } from "./fix-esm-imports.mjs";

const directories = [];

function fixture(files) {
  const root = mkdtempSync(join(tmpdir(), "fix-esm-"));
  directories.push(root);
  for (const [path, content] of Object.entries(files)) {
    const target = join(root, path);
    mkdirSync(join(target, ".."), { recursive: true });
    writeFileSync(target, content);
  }
  return root;
}

afterEach(() => {
  while (directories.length > 0) {
    rmSync(directories.pop(), { recursive: true, force: true });
  }
});

test("añade .js a imports y exports relativos sin extensión", () => {
  const root = fixture({
    "lib/utils.js": "export const cn = 1;\n",
    "button.js": [
      'import { cn } from "./lib/utils";',
      'import "./styles.css";',
      'import "react";',
      'export * from "./lib/utils";',
      'export const lazy = () => import("./lib/utils");',
      "",
    ].join("\n"),
  });

  const result = fixDirectory(root);

  const output = readFileSync(join(root, "button.js"), "utf8");
  assert.equal(result.files, 1);
  assert.equal(result.replacements, 3);
  assert.match(output, /from "\.\/lib\/utils\.js"/);
  assert.match(output, /import "\.\/styles\.css"/);
  assert.match(output, /import "react"/);
  assert.match(output, /import\("\.\/lib\/utils\.js"\)/);
});

test("normaliza declaraciones .d.ts con la extensión .js", () => {
  const root = fixture({
    "index.d.ts": 'export { cn } from "./lib/utils";\n',
    "lib/utils.d.ts": "export declare const cn: 1;\n",
  });

  fixFile(join(root, "index.d.ts"));

  assert.equal(readFileSync(join(root, "index.d.ts"), "utf8"), 'export { cn } from "./lib/utils.js";\n');
});

test("es idempotente y respeta especificadores ya resueltos", () => {
  const root = fixture({
    "lib/utils.js": "export const cn = 1;\n",
    "index.js": 'import { cn } from "./lib/utils.js";\n',
  });

  const first = fixDirectory(root);
  const second = fixDirectory(root);

  assert.equal(first.replacements, 0);
  assert.equal(second.replacements, 0);
});

test("falla si el destino no existe, sin escribir el archivo", () => {
  const root = fixture({ "index.js": 'import { cn } from "./missing";\n' });
  const before = readFileSync(join(root, "index.js"), "utf8");

  assert.throws(() => fixDirectory(root), /No se puede resolver "\.\/missing"/);
  assert.equal(readFileSync(join(root, "index.js"), "utf8"), before);
});

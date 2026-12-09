import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { FileSet } from "./files.js";
import { GenerationError, normalizeRelativePath } from "./paths.js";

const created: string[] = [];

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "saint333-files-"));
  created.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of created.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("normalizeRelativePath", () => {
  it("rechaza rutas absolutas y escapes del proyecto", () => {
    expect(() => normalizeRelativePath("../fuera.txt")).toThrow(GenerationError);
    expect(() => normalizeRelativePath("apps/../../fuera.txt")).toThrow(/path traversal/);
    expect(() => normalizeRelativePath("C:/Windows/system32")).toThrow(GenerationError);
    expect(() => normalizeRelativePath("/etc/passwd")).toThrow(GenerationError);
  });

  it("normaliza separadores de Windows", () => {
    expect(normalizeRelativePath("apps\\api\\package.json")).toBe("apps/api/package.json");
  });
});

describe("FileSet", () => {
  it("deduplica archivos compartidos con contenido idéntico", () => {
    const files = new FileSet();
    files.add("apps/web/features/catalog/api.ts", "export {};", "products");
    files.add("apps/web/features/catalog/api.ts", "export {};", "categories");
    expect(files.list()).toEqual([
      { path: "apps/web/features/catalog/api.ts", origin: "products" },
    ]);
  });

  it("falla cuando dos orígenes generan el mismo archivo con contenido distinto", () => {
    const files = new FileSet();
    files.add("apps/api/src/app.module.ts", "a", "uno");
    expect(() => {
      files.add("apps/api/src/app.module.ts", "b", "dos");
    }).toThrow(/Colisión de archivos/);
  });

  it("falla si un archivo declarado no existe", () => {
    const files = new FileSet();
    expect(() => {
      files.addFromRepo(process.cwd(), "apps/api/src/no-existe.ts");
    }).toThrow(/Archivo declarado inexistente/);
  });

  it("escribe todo o nada y no sobrescribe proyectos existentes", () => {
    const root = tempDir();
    const target = join(root, "mi-app");
    const files = new FileSet();
    files.add("package.json", "{}\n", "prueba");
    files.add("apps/api/src/main.ts", "export {};\n", "prueba");
    files.commit(target);
    expect(readFileSync(join(target, "apps/api/src/main.ts"), "utf8")).toBe("export {};\n");

    const second = new FileSet();
    second.add("package.json", "{}\n", "prueba");
    expect(() => second.commit(target)).toThrow(/ya existe y no está vacío/);
    expect(readdirSync(target).sort()).toEqual(["apps", "package.json"]);
  });

  it("permite un directorio destino existente pero vacío", () => {
    const root = tempDir();
    const target = join(root, "vacia");
    const files = new FileSet();
    files.add("README.md", "hola\n", "prueba");
    files.commit(target);
    expect(readFileSync(join(target, "README.md"), "utf8")).toBe("hola\n");
  });

  it("no deja directorios temporales si la escritura falla", () => {
    const root = tempDir();
    const target = join(root, "fallo");
    const broken = new FileSet();
    broken.add("a/b.txt", "x", "prueba");
    // Un archivo con el nombre de un directorio necesario hace fallar la escritura.
    broken.add("a", "no es un directorio", "prueba");
    expect(() => broken.commit(target)).toThrow();
    expect(existsSync(target)).toBe(false);
    expect(readdirSync(root).filter((entry) => entry.startsWith(".fallo.tmp-"))).toEqual([]);
  });
});

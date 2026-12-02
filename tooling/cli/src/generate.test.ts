import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PUBLISHED_VERSIONS, generateProject, validateProjectName } from "./generate.js";

describe("validateProjectName", () => {
  it("acepta nombres en minúsculas con guiones", () => {
    expect(validateProjectName("mi-tienda-2")).toBeNull();
  });

  it("rechaza nombres vacíos, con mayúsculas, espacios o rutas", () => {
    expect(validateProjectName("")).not.toBeNull();
    expect(validateProjectName("MiApp")).not.toBeNull();
    expect(validateProjectName("mi app")).not.toBeNull();
    expect(validateProjectName("../evil")).not.toBeNull();
  });
});

describe("plantilla real", () => {
  const read = (file: string) => readFileSync(new URL(`../../templates/app/${file}`, import.meta.url), "utf8");

  it("incluye archivos TSX y compila JSX en el tsconfig", () => {
    const tsconfig = JSON.parse(read("tsconfig.json")) as {
      compilerOptions: { jsx?: string };
      include: string[];
    };
    expect(tsconfig.include).toContain("src/**/*.tsx");
    expect(tsconfig.compilerOptions.jsx).toBe("react-jsx");
  });

  it("declara React y sus tipos para consumir ui y layouts", () => {
    const pkg = JSON.parse(read("package.json")) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    expect(pkg.dependencies).toHaveProperty("react");
    expect(pkg.dependencies).toHaveProperty("react-dom");
    expect(pkg.devDependencies).toHaveProperty("@types/react");
    expect(pkg.devDependencies).toHaveProperty("@types/react-dom");
  });
});

describe("generateProject", () => {
  let root: string;
  let templateDir: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "create-app-"));
    templateDir = join(root, "template");
    mkdirSync(join(templateDir, "src"), { recursive: true });
    writeFileSync(
      join(templateDir, "package.json"),
      JSON.stringify({
        name: "__PROJECT_NAME__",
        dependencies: {
          "@saint333/ui": "__VERSIONS_UI__",
          "@saint333/layouts": "__VERSIONS_LAYOUTS__",
          "@saint333/api-client": "__VERSIONS_API_CLIENT__",
        },
      }),
    );
    writeFileSync(join(templateDir, "src", "index.ts"), "export const app = '__PROJECT_NAME__';\n");
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("copia la plantilla, sustituye el nombre y fija versiones publicadas", () => {
    const targetDir = join(root, "mi-app");
    const files = generateProject({ templateDir, targetDir, projectName: "mi-app" });

    expect(files.sort()).toEqual(["package.json", join("src", "index.ts")].sort());
    const pkg = JSON.parse(readFileSync(join(targetDir, "package.json"), "utf8")) as {
      name: string;
      dependencies: Record<string, string>;
    };
    expect(pkg.name).toBe("mi-app");
    expect(pkg.dependencies["@saint333/ui"]).toBe(PUBLISHED_VERSIONS["@saint333/ui"]);
    expect(pkg.dependencies["@saint333/layouts"]).toBe(PUBLISHED_VERSIONS["@saint333/layouts"]);
    expect(pkg.dependencies["@saint333/api-client"]).toBe(PUBLISHED_VERSIONS["@saint333/api-client"]);
    expect(readFileSync(join(targetDir, "src", "index.ts"), "utf8")).toContain("'mi-app'");
  });

  it("no sobrescribe un directorio de destino que ya tiene contenido", () => {
    const targetDir = join(root, "ocupado");
    mkdirSync(targetDir);
    writeFileSync(join(targetDir, "keep.txt"), "x");

    expect(() => generateProject({ templateDir, targetDir, projectName: "ocupado" })).toThrow(
      /no está vacío/,
    );
    expect(existsSync(join(targetDir, "package.json"))).toBe(false);
  });

  it("rechaza un nombre inválido sin crear nada", () => {
    const targetDir = join(root, "Bad Name");
    expect(() => generateProject({ templateDir, targetDir, projectName: "Bad Name" })).toThrow();
    expect(existsSync(targetDir)).toBe(false);
  });
});

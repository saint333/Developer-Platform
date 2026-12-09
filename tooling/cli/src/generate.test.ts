import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CONFIG_FILE, PUBLISHED_VERSIONS, generateProject, validateProjectName } from "./generate.js";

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

  it("documenta los módulos e ignora artefactos locales", () => {
    expect(read("README.md")).toContain("__MODULES__");
    const gitignore = read(".gitignore");
    expect(gitignore).toContain("node_modules/");
    expect(gitignore).toContain("dist/");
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

    expect(files.sort()).toEqual(["package.json", CONFIG_FILE, join("src", "index.ts")].sort());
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

  it("registra la plantilla y los módulos resueltos en la configuración", () => {
    const targetDir = join(root, "con-modulos");
    generateProject({
      templateDir,
      targetDir,
      projectName: "con-modulos",
      templateName: "app",
      modules: ["sales", "core", "products", "warehouses", "inventory", "customers"],
    });

    const config = JSON.parse(readFileSync(join(targetDir, CONFIG_FILE), "utf8")) as {
      name: string;
      template: string;
      modules: string[];
      tenancyMode: string;
    };
    expect(config.name).toBe("con-modulos");
    expect(config.tenancyMode).toBe("multi");
    expect(config.template).toBe("app");
    // El preset core se expande a módulos reales y el orden respeta las dependencias.
    expect(config.modules).not.toContain("core");
    expect(config.modules).toEqual(expect.arrayContaining(["auth", "inventory", "sales"]));
    expect(config.modules.indexOf("categories")).toBeLessThan(config.modules.indexOf("products"));
    expect(config.modules.indexOf("products")).toBeLessThan(config.modules.indexOf("inventory"));
    expect(config.modules.indexOf("inventory")).toBeLessThan(config.modules.indexOf("sales"));
    expect(config.modules.indexOf("customers")).toBeLessThan(config.modules.indexOf("sales"));
  });

  it("añade las dependencias ausentes en la configuración generada", () => {
    const targetDir = join(root, "con-deps");
    generateProject({ templateDir, targetDir, projectName: "con-deps", modules: ["inventory"] });

    const config = JSON.parse(readFileSync(join(targetDir, CONFIG_FILE), "utf8")) as {
      modules: string[];
    };
    expect(config.modules).toEqual(
      expect.arrayContaining(["audit", "categories", "products", "warehouses", "inventory"]),
    );
  });

  it("escribe el modo single solicitado en platform.config.json", () => {
    const targetDir = join(root, "single-app");
    generateProject({
      templateDir,
      targetDir,
      projectName: "single-app",
      modules: ["health"],
      tenancyMode: "single",
    });
    const config = JSON.parse(readFileSync(join(targetDir, CONFIG_FILE), "utf8")) as {
      tenancyMode: string;
    };
    expect(config.tenancyMode).toBe("single");
  });

  it("rechaza una plantilla inexistente sin crear nada", () => {
    const targetDir = join(root, "sin-plantilla");
    expect(() =>
      generateProject({
        templateDir: join(root, "no-existe"),
        targetDir,
        projectName: "sin-plantilla",
        templateName: "no-existe",
      }),
    ).toThrow(/Plantilla no encontrada/);
    expect(existsSync(targetDir)).toBe(false);
  });
});

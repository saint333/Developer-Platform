import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  buildAppShellFile,
  buildHomePage,
  buildNavigationFile,
  transformRootLayout,
  validateNavigation,
} from "./web.js";

const repoRoot = fileURLToPath(new URL("../../../..", import.meta.url));
const layout = readFileSync(`${repoRoot}apps/web/app/layout.tsx`, "utf8");

describe("validateNavigation", () => {
  it("acepta rutas y etiquetas únicas", () => {
    expect(() => {
      validateNavigation([
        { label: "Productos", href: "/catalog/products", icon: "Boxes" },
        { label: "Clientes", href: "/customers", icon: "Users" },
      ]);
    }).not.toThrow();
  });

  it("rechaza rutas duplicadas", () => {
    expect(() => {
      validateNavigation([
        { label: "Productos", href: "/catalog/products", icon: "Boxes" },
        { label: "Catálogo", href: "/catalog/products", icon: "Boxes" },
      ]);
    }).toThrow(/Ruta duplicada/);
  });

  it("rechaza etiquetas repetidas en rutas distintas", () => {
    expect(() => {
      validateNavigation([
        { label: "Productos", href: "/catalog/products", icon: "Boxes" },
        { label: "Productos", href: "/catalog/other", icon: "Boxes" },
      ]);
    }).toThrow(/Etiqueta de menú duplicada/);
  });
});

describe("buildNavigationFile", () => {
  it("importa solo los iconos usados y genera entradas tipadas", () => {
    const file = buildNavigationFile([
      { label: "Productos", href: "/catalog/products", icon: "Boxes" },
      { label: "Clientes", href: "/customers", icon: "Users" },
      { label: "Almacenes", href: "/warehouses", icon: "Boxes" },
    ]);
    expect(file).toContain('import { Boxes, Users, type LucideIcon } from "lucide-react";');
    expect(file).toContain('{ label: "Productos", href: "/catalog/products", icon: Boxes }');
    expect(file.split("icon: Boxes").length - 1).toBe(2);
  });
});

describe("transformRootLayout", () => {
  it("renombra el título y monta el shell cuando hay autenticación", () => {
    const transformed = transformRootLayout(layout, { projectName: "tienda", withShell: true });
    expect(transformed).toContain('title: "tienda"');
    expect(transformed).toContain('import "./globals.css";');
    expect(transformed).toContain("<AppShell>{children}</AppShell>");
  });

  it("no monta el shell sin autenticación", () => {
    const transformed = transformRootLayout(layout, { projectName: "sin-auth", withShell: false });
    expect(transformed).not.toContain("AppShell");
    expect(transformed).toContain("<ThemeProvider>{children}</ThemeProvider>");
  });

  it("falla si el layout cambia de estructura", () => {
    expect(() => transformRootLayout("export default function X() {}", { projectName: "x", withShell: false })).toThrow(
      /marcadores esperados/,
    );
  });
});

describe("buildHomePage", () => {
  it("redirige a la primera ruta generada", () => {
    const page = buildHomePage({ firstHref: "/catalog/products", moduleLabels: ["Productos"] });
    expect(page).toContain('redirect("/catalog/products")');
  });

  it("explica la composición cuando no hay interfaz", () => {
    const page = buildHomePage({ firstHref: null, moduleLabels: ["Salud"] });
    expect(page).toContain('["Salud"]');
    expect(page).toContain("Módulos generados");
  });
});

describe("buildAppShellFile", () => {
  it("incluye el nombre de la aplicación y el cierre de sesión", () => {
    const shell = buildAppShellFile("mi-app");
    expect(shell).toContain('const APP_NAME = "mi-app";');
    expect(shell).toContain("RequireAuth");
  });
});

import { GenerationError } from "./paths.js";

/**
 * Frontend generado (FASE 4).
 *
 * Los módulos aportan sus componentes y páginas tal cual. Lo que sí depende de la composición
 * —el menú, el shell autenticado y la página de inicio— se genera a partir de la navegación
 * declarada en los manifiestos, para no duplicar rutas ni entradas de menú.
 */

export interface NavigationEntry {
  readonly label: string;
  readonly href: string;
  readonly icon: string;
}

/** Valida la navegación declarada por los módulos: sin hrefs ni etiquetas duplicados. */
export function validateNavigation(entries: readonly NavigationEntry[]): void {
  const issues: string[] = [];
  const hrefs = new Set<string>();
  const labels = new Map<string, string>();
  for (const entry of entries) {
    if (hrefs.has(entry.href)) {
      issues.push(`Ruta duplicada en la navegación: ${entry.href}`);
    }
    hrefs.add(entry.href);
    const previous = labels.get(entry.label);
    if (previous && previous !== entry.href) {
      issues.push(
        `Etiqueta de menú duplicada: "${entry.label}" para ${previous} y ${entry.href}.`,
      );
    }
    labels.set(entry.label, entry.href);
  }
  if (issues.length > 0) {
    throw new GenerationError(issues);
  }
}

/** Archivo de navegación tipado con los iconos de lucide-react. */
export function buildNavigationFile(entries: readonly NavigationEntry[]): string {
  const icons = [...new Set(entries.map((entry) => entry.icon))].sort();
  const items = entries
    .map((entry) => `  { label: ${JSON.stringify(entry.label)}, href: ${JSON.stringify(entry.href)}, icon: ${entry.icon} },`)
    .join("\n");
  return `import { ${icons.join(", ")}, type LucideIcon } from "lucide-react";

/** Navegación generada desde los manifiestos de módulos (ADR 029). */
export interface NavDefinition {
  label: string;
  href: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: readonly NavDefinition[] = [
${items}
];
`;
}

/** Shell autenticado: una sola definición para toda la aplicación generada. */
export function buildAppShellFile(projectName: string): string {
  return `"use client";

import { Button, ThemeToggle } from "@saint333/ui";
import { DashboardLayout, type NavItem, type RenderLink } from "@saint333/layouts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LayoutDashboard, LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";

import { ApiError } from "../api/client";
import { AuthProvider, useAuth } from "../auth/auth-provider";
import { OrganizationSelector } from "../auth/organization-selector";
import { RequireAuth } from "../auth/require-auth";
import { NAV_ITEMS } from "./navigation";

const APP_NAME = ${JSON.stringify(projectName)};

export function AppShell({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            refetchOnWindowFocus: false,
            retry: (failureCount, error) =>
              !(error instanceof ApiError && [401, 403, 404].includes(error.status)) &&
              failureCount < 1,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <AppFrame>{children}</AppFrame>
      </AuthProvider>
    </QueryClientProvider>
  );
}

function AppFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { status, signOut } = useAuth();

  const navItems: NavItem[] = NAV_ITEMS.map((item) => ({
    label: item.label,
    href: item.href,
    icon: item.icon,
    active: pathname === item.href || pathname.startsWith(\`\${item.href}/\`),
  }));

  const renderLink: RenderLink = (item, className) => {
    const Icon = item.icon;
    return (
      <Link
        href={item.href}
        className={className}
        aria-current={item.active ? "page" : undefined}
      >
        {Icon ? <Icon aria-hidden="true" className="size-4 shrink-0" /> : null}
        <span className="flex-1">{item.label}</span>
      </Link>
    );
  };

  return (
    <DashboardLayout
      navItems={navItems}
      brand={{ name: APP_NAME, href: "/", icon: LayoutDashboard }}
      title={APP_NAME}
      actions={
        <>
          <OrganizationSelector />
          <ThemeToggle />
        </>
      }
      userMenu={
        status === "authenticated" ? (
          <Button variant="ghost" size="sm" onClick={() => void signOut()}>
            <LogOut aria-hidden="true" className="size-4" />
            Salir
          </Button>
        ) : null
      }
      renderLink={renderLink}
    >
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
        <RequireAuth>{children}</RequireAuth>
      </div>
    </DashboardLayout>
  );
}
`;
}

export interface RootLayoutOptions {
  readonly projectName: string;
  /** `false` cuando la composición no incluye `auth`: sin sesión no hay shell autenticado. */
  readonly withShell: boolean;
}

/**
 * Adapta el layout real de `apps/web/app/layout.tsx`: título del proyecto y, si hay auth, el
 * shell generado. Falla si el archivo cambió de forma incompatible en lugar de generar algo roto.
 */
export function transformRootLayout(source: string, options: RootLayoutOptions): string {
  const titlePattern = /title: "Developer Platform"/;
  const descriptionPattern = /description: "Plataforma base para aplicaciones de negocio"/;
  const themeMarker = "<ThemeProvider>{children}</ThemeProvider>";
  if (!titlePattern.test(source) || !descriptionPattern.test(source)) {
    throw new GenerationError([
      "El layout de apps/web/app/layout.tsx no tiene los marcadores esperados (título y descripción).",
    ]);
  }
  let output = source
    .replace(titlePattern, `title: ${JSON.stringify(options.projectName)}`)
    .replace(descriptionPattern, 'description: "Aplicación empresarial generada con Developer Platform"')
    // El proyecto generado carga su propio CSS: paquetes publicados + fuentes de la app.
    .replace('import "@saint333/layouts/styles.css";', 'import "./globals.css";');
  if (options.withShell) {
    if (!output.includes(themeMarker)) {
      throw new GenerationError([
        "No se encontró <ThemeProvider>{children}</ThemeProvider> en apps/web/app/layout.tsx.",
      ]);
    }
    output = output.replace(
      'import { ThemeProvider } from "@saint333/ui";',
      'import { ThemeProvider } from "@saint333/ui";\nimport { AppShell } from "../features/shell/app-shell";',
    );
    output = output.replace(
      themeMarker,
      "<ThemeProvider>\n          <AppShell>{children}</AppShell>\n        </ThemeProvider>",
    );
  }
  return output;
}

/** Página de inicio: redirige a la primera ruta disponible o explica que no hay interfaz. */
export function buildHomePage(options: {
  readonly firstHref: string | null;
  readonly moduleLabels: readonly string[];
}): string {
  if (options.firstHref) {
    return `import { redirect } from "next/navigation";

/** La aplicación arranca en su primera sección generada. */
export default function HomePage(): void {
  redirect(${JSON.stringify(options.firstHref)});
}
`;
  }
  return `import { Card, CardContent, CardDescription, CardHeader, CardTitle, PageHeader } from "@saint333/ui";
import type { ReactElement } from "react";

const MODULES = ${JSON.stringify(options.moduleLabels)} as const;

export default function HomePage(): ReactElement {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-6 lg:p-10">
      <PageHeader
        title="Aplicación lista"
        description="Esta composición no incluye módulos con interfaz web. La API se sirve desde apps/api (Swagger en /docs)."
      />
      <Card>
        <CardHeader>
          <CardTitle>Módulos generados</CardTitle>
          <CardDescription>La selección queda registrada en platform.config.json.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="list-inside list-disc text-sm text-muted-foreground">
            {MODULES.map((module) => (
              <li key={module}>{module}</li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </main>
  );
}
`;
}

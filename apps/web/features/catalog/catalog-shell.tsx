"use client";

import { Button, ThemeToggle } from "@saint333/ui";
import { DashboardLayout, type NavItem, type RenderLink } from "@saint333/layouts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Boxes, Layers, LogOut, ScrollText, Settings, Shield, Tags, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";

import { ApiError } from "../api/client";
import { AuthProvider, useAuth } from "../auth/auth-provider";
import { OrganizationSelector } from "../auth/organization-selector";
import { RequireAuth } from "../auth/require-auth";

export function CatalogShell({ children }: { children: ReactNode }) {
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
        <CatalogFrame>{children}</CatalogFrame>
      </AuthProvider>
    </QueryClientProvider>
  );
}

function CatalogFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { status, signOut, can } = useAuth();

  const entries: (NavItem & { permission: string })[] = [
    {
      label: "Categorías",
      href: "/catalog/categories",
      icon: Tags,
      active: pathname.startsWith("/catalog/categories"),
      permission: "categories.read",
    },
    {
      label: "Productos",
      href: "/catalog/products",
      icon: Boxes,
      active: pathname.startsWith("/catalog/products"),
      permission: "products.read",
    },
    {
      label: "Variantes",
      href: "/catalog/variants",
      icon: Layers,
      active: pathname.startsWith("/catalog/variants"),
      permission: "variants.read",
    },
    {
      label: "Organización",
      href: "/settings/organization",
      icon: Settings,
      active: pathname.startsWith("/settings/organization"),
      permission: "organizations.read",
    },
    {
      label: "Usuarios",
      href: "/settings/users",
      icon: Users,
      active: pathname.startsWith("/settings/users"),
      permission: "users.read",
    },
    {
      label: "Roles",
      href: "/settings/roles",
      icon: Shield,
      active: pathname.startsWith("/settings/roles"),
      permission: "roles.read",
    },
    {
      label: "Auditoría",
      href: "/settings/audit",
      icon: ScrollText,
      active: pathname.startsWith("/settings/audit"),
      permission: "audit.read",
    },
  ];
  // Mientras carga la sesión se conserva la navegación; luego solo se ofrecen módulos legibles.
  const navItems = entries.filter(
    (item) => status !== "authenticated" || can(item.permission),
  );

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
      brand={{ name: "Developer Platform", href: "/catalog/categories", icon: Boxes }}
      title="Catálogo"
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

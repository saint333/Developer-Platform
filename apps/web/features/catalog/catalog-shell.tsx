"use client";

import { Button, ThemeToggle } from "@saint333/ui";
import { DashboardLayout, type NavItem, type RenderLink } from "@saint333/layouts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Boxes, Layers, LogOut, Tags } from "lucide-react";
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
  const { status, signOut } = useAuth();

  const navItems: NavItem[] = [
    {
      label: "Categorías",
      href: "/catalog/categories",
      icon: Tags,
      active: pathname.startsWith("/catalog/categories"),
    },
    {
      label: "Productos",
      href: "/catalog/products",
      icon: Boxes,
      active: pathname.startsWith("/catalog/products"),
    },
    {
      label: "Variantes",
      href: "/catalog/variants",
      icon: Layers,
      active: pathname.startsWith("/catalog/variants"),
    },
  ];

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

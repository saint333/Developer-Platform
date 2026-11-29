"use client";

import { Sheet, SheetContent, SheetTitle } from "@developer-platform/ui";
import { useState, type ReactNode } from "react";

import { Navbar } from "./navbar";
import { Sidebar, type SidebarBrand } from "./sidebar";
import type { NavItem, RenderLink } from "./nav";

export type DashboardLayoutProps = {
  children: ReactNode;
  navItems: NavItem[];
  brand?: SidebarBrand;
  title?: string;
  /** Acciones de cabecera (tema, notificaciones, botones). */
  actions?: ReactNode;
  userMenu?: ReactNode;
  sidebarFooter?: ReactNode;
  renderLink?: RenderLink;
  /** Ancho de la barra lateral en escritorio. */
  sidebarWidth?: "sm" | "md";
};

/**
 * Shell de aplicación autenticada. `AdminLayout` se cubre con este mismo
 * componente y una navegación distinta: no se duplica el layout.
 */
export function DashboardLayout({
  children,
  navItems,
  brand,
  title,
  actions,
  userMenu,
  sidebarFooter,
  renderLink,
  sidebarWidth = "md",
}: DashboardLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const offsetClass = sidebarWidth === "sm" ? "md:pl-60" : "md:pl-64";
  const widthClass = sidebarWidth === "sm" ? "md:w-60" : "md:w-64";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <aside
        className={`fixed inset-y-0 left-0 hidden border-r border-border bg-card md:block ${widthClass}`}
      >
        <Sidebar
          items={navItems}
          brand={brand}
          footer={sidebarFooter}
          renderLink={renderLink}
        />
      </aside>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="p-0">
          <SheetTitle className="sr-only">Navegación</SheetTitle>
          <Sidebar
            items={navItems}
            brand={brand}
            footer={sidebarFooter}
            renderLink={renderLink}
            onNavigate={() => {
              setMobileOpen(false);
            }}
          />
        </SheetContent>
      </Sheet>

      <div className={`flex min-h-screen flex-col ${offsetClass}`}>
        <Navbar
          title={title}
          actions={actions}
          userMenu={userMenu}
          onOpenMobileNav={() => {
            setMobileOpen(true);
          }}
        />
        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}

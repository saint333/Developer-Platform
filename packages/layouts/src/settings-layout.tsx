"use client";

import { PageHeader, cn } from "@developer-platform/ui";
import type { ReactNode } from "react";

import { DashboardLayout, type DashboardLayoutProps } from "./dashboard-layout";
import { NavList, type NavItem } from "./nav";

export type SettingsLayoutProps = Omit<DashboardLayoutProps, "children"> & {
  title: string;
  description?: string;
  /** Secciones de ajustes mostradas junto al contenido. */
  sections: NavItem[];
  children: ReactNode;
};

/** Ajustes = shell de dashboard + navegación de secciones: sin layout duplicado. */
export function SettingsLayout({
  title,
  description,
  sections,
  children,
  ...shell
}: SettingsLayoutProps) {
  return (
    <DashboardLayout {...shell} title={title}>
      <div className="flex flex-col gap-6">
        <PageHeader title={title} description={description} />
        <div className="flex flex-col gap-6 lg:flex-row">
          <aside className="lg:w-56 lg:shrink-0">
            <NavList items={sections} renderLink={shell.renderLink} className={cn("lg:sticky lg:top-20")} />
          </aside>
          <div className="min-w-0 flex-1">{children}</div>
        </div>
      </div>
    </DashboardLayout>
  );
}

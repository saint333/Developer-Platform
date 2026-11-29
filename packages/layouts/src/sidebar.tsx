"use client";

import { cn } from "@developer-platform/ui";
import { LayoutDashboard, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { NavList, type NavItem, type RenderLink } from "./nav";

export type SidebarBrand = {
  name: string;
  href?: string;
  icon?: LucideIcon;
};

export type SidebarProps = {
  items: NavItem[];
  brand?: SidebarBrand;
  footer?: ReactNode;
  renderLink?: RenderLink;
  onNavigate?: () => void;
  className?: string;
};

export function Sidebar({ items, brand, footer, renderLink, onNavigate, className }: SidebarProps) {
  const BrandIcon = brand?.icon ?? LayoutDashboard;

  return (
    <div className={cn("flex h-full flex-col gap-6 p-4", className)}>
      <a
        href={brand?.href ?? "/"}
        className="flex items-center gap-2 rounded-md px-2 py-1 text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <BrandIcon aria-hidden="true" className="size-4" />
        </span>
        {brand?.name ?? "Developer Platform"}
      </a>

      <NavList items={items} renderLink={renderLink} onNavigate={onNavigate} className="flex-1" />

      {footer ? <div className="border-t border-border pt-3">{footer}</div> : null}
    </div>
  );
}

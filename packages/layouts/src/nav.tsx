"use client";

import { cn } from "@developer-platform/ui";
import type { LucideIcon } from "lucide-react";
import type { ReactElement } from "react";

export type NavItem = {
  label: string;
  href: string;
  icon?: LucideIcon;
  active?: boolean;
  badge?: string;
};

/** Permite sustituir el `<a>` por el Link del framework sin acoplar el paquete. */
export type RenderLink = (item: NavItem, className: string) => ReactElement;

export type NavListProps = {
  items: NavItem[];
  renderLink?: RenderLink;
  onNavigate?: () => void;
  className?: string;
};

export function NavList({ items, renderLink, onNavigate, className }: NavListProps) {
  return (
    <nav aria-label="Navegación principal" className={cn("flex flex-col gap-1", className)}>
      {items.map((item) => {
        const className = cn(
          "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          item.active
            ? "bg-primary text-primary-foreground"
            : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
        );

        const Icon = item.icon;
        const content = (
          <>
            {Icon ? <Icon aria-hidden="true" className="size-4 shrink-0" /> : null}
            <span className="flex-1">{item.label}</span>
            {item.badge ? (
              <span className="rounded-full bg-secondary px-1.5 text-xs text-secondary-foreground">
                {item.badge}
              </span>
            ) : null}
          </>
        );

        return renderLink ? (
          <div key={item.href} onClick={onNavigate}>
            {renderLink(item, className)}
          </div>
        ) : (
          <a
            key={item.href}
            href={item.href}
            aria-current={item.active ? "page" : undefined}
            onClick={onNavigate}
            className={className}
          >
            {content}
          </a>
        );
      })}
    </nav>
  );
}

import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "../lib/utils";

export type BreadcrumbItem = {
  label: string;
  href?: string;
  icon?: ReactNode;
};

export type BreadcrumbNavigationProps = {
  items: BreadcrumbItem[];
  className?: string;
};

export function BreadcrumbNavigation({ items, className }: BreadcrumbNavigationProps) {
  return (
    <nav aria-label="Ruta de navegación" className={cn("text-sm", className)}>
      <ol className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <li key={`${item.label}-${String(index)}`} className="flex items-center gap-1.5">
              {item.href && !isLast ? (
                <a
                  href={item.href}
                  className="flex items-center gap-1 rounded-sm transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {item.icon}
                  {item.label}
                </a>
              ) : (
                <span
                  aria-current={isLast ? "page" : undefined}
                  className={cn("flex items-center gap-1", isLast && "font-medium text-foreground")}
                >
                  {item.icon}
                  {item.label}
                </span>
              )}
              {isLast ? null : <ChevronRight aria-hidden="true" className="size-3.5 shrink-0" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

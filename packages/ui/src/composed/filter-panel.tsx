"use client";

import { SlidersHorizontal } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "../lib/utils";
import { Button } from "../primitives/button";

export type FilterPanelProps = {
  children: ReactNode;
  title?: string;
  activeCount?: number;
  onReset?: () => void;
  resetLabel?: string;
  className?: string;
};

export function FilterPanel({
  children,
  title = "Filtros",
  activeCount = 0,
  onReset,
  resetLabel = "Limpiar",
  className,
}: FilterPanelProps) {
  return (
    <aside aria-label={title} className={cn("flex flex-col gap-4 rounded-lg border border-border p-4", className)}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-medium text-foreground">
          <SlidersHorizontal aria-hidden="true" className="size-4 text-muted-foreground" />
          {title}
          {activeCount > 0 ? (
            <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground">
              {activeCount}
            </span>
          ) : null}
        </h2>
        {onReset ? (
          <Button variant="ghost" size="sm" onClick={onReset} disabled={activeCount === 0}>
            {resetLabel}
          </Button>
        ) : null}
      </div>
      <div className="flex flex-col gap-3">{children}</div>
    </aside>
  );
}

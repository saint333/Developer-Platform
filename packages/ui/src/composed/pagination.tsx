"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "../lib/utils";
import { Button } from "../primitives/button";

export type PaginationProps = {
  /** Página actual, base 1. */
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  className?: string;
};

function pageRange(current: number, total: number): (number | "ellipsis-left" | "ellipsis-right")[] {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);

  const pages = new Set<number>([1, total, current, current - 1, current + 1]);
  const sorted = [...pages].filter((value) => value >= 1 && value <= total).sort((a, b) => a - b);

  const result: (number | "ellipsis-left" | "ellipsis-right")[] = [];
  sorted.forEach((value, index) => {
    const previous = sorted[index - 1];
    if (index > 0 && previous !== undefined && value - previous > 1) {
      result.push(value === total ? "ellipsis-right" : "ellipsis-left");
    }
    result.push(value);
  });
  return result;
}

export function Pagination({ page, totalPages, onPageChange, className }: PaginationProps) {
  if (totalPages <= 1) return null;

  return (
    <nav aria-label="Paginación" className={cn("flex items-center justify-center gap-1", className)}>
      <Button
        variant="outline"
        size="icon"
        aria-label="Página anterior"
        disabled={page <= 1}
        onClick={() => {
          onPageChange(page - 1);
        }}
      >
        <ChevronLeft className="size-4" />
      </Button>

      {pageRange(page, totalPages).map((item) =>
        typeof item === "number" ? (
          <Button
            key={item}
            variant={item === page ? "default" : "ghost"}
            size="icon"
            aria-label={`Página ${String(item)}`}
            aria-current={item === page ? "page" : undefined}
            onClick={() => {
              onPageChange(item);
            }}
          >
            {item}
          </Button>
        ) : (
          <span key={item} aria-hidden="true" className="px-2 text-sm text-muted-foreground">
            …
          </span>
        ),
      )}

      <Button
        variant="outline"
        size="icon"
        aria-label="Página siguiente"
        disabled={page >= totalPages}
        onClick={() => {
          onPageChange(page + 1);
        }}
      >
        <ChevronRight className="size-4" />
      </Button>
    </nav>
  );
}

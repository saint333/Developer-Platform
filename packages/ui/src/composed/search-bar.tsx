"use client";

import { Search, X } from "lucide-react";
import type { ComponentProps } from "react";

import { cn } from "../lib/utils";
import { Input } from "../primitives/input";

export type SearchBarProps = {
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  /** Si se define, la barra se envuelve en un formulario. */
  onSubmit?: (value: string) => void;
  className?: string;
  inputProps?: Omit<ComponentProps<"input">, "value" | "onChange" | "className">;
};

export function SearchBar({
  value,
  onValueChange,
  placeholder = "Buscar…",
  onSubmit,
  className,
  inputProps,
}: SearchBarProps) {
  const content = (
    <div className={cn("relative", className)}>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type="search"
        value={value}
        onChange={(event) => {
          onValueChange(event.target.value);
        }}
        placeholder={placeholder}
        className="pl-9 pr-9"
        aria-label={placeholder}
        {...inputProps}
      />
      {value ? (
        <button
          type="button"
          onClick={() => {
            onValueChange("");
          }}
          aria-label="Limpiar búsqueda"
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm p-1 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="size-4" />
        </button>
      ) : null}
    </div>
  );

  if (!onSubmit) return content;

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(value);
      }}
    >
      {content}
    </form>
  );
}

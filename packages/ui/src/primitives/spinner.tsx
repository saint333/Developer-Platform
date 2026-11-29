import type { ComponentProps } from "react";

import { cn } from "../lib/utils";

const sizes = {
  sm: "size-4 border-2",
  md: "size-5 border-2",
  lg: "size-8 border-[3px]",
} as const;

export type SpinnerProps = ComponentProps<"span"> & {
  size?: keyof typeof sizes;
  label?: string;
};

/** Indicador de carga sin dependencias de iconos. */
export function Spinner({ className, size = "md", label = "Cargando", ...props }: SpinnerProps) {
  return (
    <span role="status" className={cn("inline-flex items-center", className)} {...props}>
      <span
        aria-hidden="true"
        className={cn(
          "animate-spin rounded-full border-muted-foreground/30 border-t-primary",
          sizes[size],
        )}
      />
      <span className="sr-only">{label}</span>
    </span>
  );
}

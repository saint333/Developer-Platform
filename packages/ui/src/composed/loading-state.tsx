import { cn } from "../lib/utils";
import { Skeleton } from "../primitives/skeleton";

export type LoadingStateProps = {
  rows?: number;
  label?: string;
  className?: string;
};

export function LoadingState({ rows = 3, label = "Cargando contenido", className }: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn("flex flex-col gap-3 rounded-lg border border-border p-6", className)}
    >
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-3">
          <Skeleton className="size-10 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

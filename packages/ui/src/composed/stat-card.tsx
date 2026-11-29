import { ArrowDownRight, ArrowUpRight, type LucideIcon } from "lucide-react";

import { cn } from "../lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "../primitives/card";

export type StatCardProps = {
  label: string;
  value: string;
  /** Variación porcentual respecto al periodo anterior. */
  delta?: number;
  description?: string;
  icon?: LucideIcon;
  className?: string;
};

export function StatCard({ label, value, delta, description, icon: Icon, className }: StatCardProps) {
  const isPositive = typeof delta === "number" && delta >= 0;

  return (
    <Card className={cn("p-6", className)}>
      <CardHeader className="flex-row items-start justify-between gap-2 p-0">
        <CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle>
        {Icon ? <Icon aria-hidden="true" className="size-4 text-muted-foreground" /> : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-1 p-0 pt-3">
        <span className="text-2xl font-semibold tracking-tight text-foreground">{value}</span>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {typeof delta === "number" ? (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 font-medium",
                isPositive ? "text-success" : "text-destructive",
              )}
            >
              {isPositive ? (
                <ArrowUpRight aria-hidden="true" className="size-3.5" />
              ) : (
                <ArrowDownRight aria-hidden="true" className="size-3.5" />
              )}
              {Math.abs(delta)}%
            </span>
          ) : null}
          {description ? <span className="text-muted-foreground">{description}</span> : null}
        </div>
      </CardContent>
    </Card>
  );
}

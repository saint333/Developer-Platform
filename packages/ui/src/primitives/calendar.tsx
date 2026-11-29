"use client";

import { DayPicker } from "react-day-picker";
import "react-day-picker/style.css";
import type { ComponentProps } from "react";

import { cn } from "../lib/utils";

export type CalendarProps = ComponentProps<typeof DayPicker>;

/** Calendario de selección simple o de rango. */
export function Calendar({ className, ...props }: CalendarProps) {
  return (
    <DayPicker
      className={cn(
        "rounded-md p-2 [--rdp-accent-color:var(--primary)] [--rdp-accent-background-color:var(--accent)] [--rdp-day_button-border-radius:var(--radius-md)] [--rdp-today-color:var(--primary)]",
        className,
      )}
      {...props}
    />
  );
}

"use client";

import { format } from "date-fns";
import { es } from "date-fns/locale";
import { Calendar as CalendarIcon } from "lucide-react";
import { useState } from "react";
import type { DateRange } from "react-day-picker";

import { cn } from "../lib/utils";
import { Button } from "../primitives/button";
import { Calendar } from "../primitives/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "../primitives/popover";

export type DateRangePickerProps = {
  value?: DateRange;
  onChange?: (range: DateRange | undefined) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
};

export function DateRangePicker({
  value,
  onChange,
  placeholder = "Seleccionar rango",
  className,
  disabled = false,
}: DateRangePickerProps) {
  const [internal, setInternal] = useState<DateRange | undefined>(value);
  const selected = value ?? internal;

  const handleSelect = (range: DateRange | undefined) => {
    setInternal(range);
    onChange?.(range);
  };

  const label =
    selected?.from ? (
      selected.to ? (
        `${format(selected.from, "dd MMM yyyy", { locale: es })} – ${format(selected.to, "dd MMM yyyy", { locale: es })}`
      ) : (
        format(selected.from, "dd MMM yyyy", { locale: es })
      )
    ) : (
      <span className="text-muted-foreground">{placeholder}</span>
    );

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          disabled={disabled}
          className={cn("w-full justify-start gap-2 font-normal sm:w-72", className)}
        >
          <CalendarIcon aria-hidden="true" className="size-4 text-muted-foreground" />
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0">
        <Calendar mode="range" selected={selected} onSelect={handleSelect} numberOfMonths={1} />
      </PopoverContent>
    </Popover>
  );
}

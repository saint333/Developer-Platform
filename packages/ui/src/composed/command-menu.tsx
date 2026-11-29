"use client";

import { Search, type LucideIcon } from "lucide-react";
import { useMemo, useState, type KeyboardEvent } from "react";

import { cn } from "../lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "../primitives/dialog";
import { Input } from "../primitives/input";

export type CommandMenuItem = {
  id: string;
  label: string;
  group?: string;
  icon?: LucideIcon;
  onSelect: () => void;
};

export type CommandMenuProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: CommandMenuItem[];
  placeholder?: string;
  emptyMessage?: string;
};

/** Paleta de comandos: filtrado por texto y navegación con flechas y Enter. */
export function CommandMenu({
  open,
  onOpenChange,
  items,
  placeholder = "Escribe un comando o busca…",
  emptyMessage = "Sin resultados",
}: CommandMenuProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const filtered = useMemo(
    () =>
      items.filter((item) => item.label.toLowerCase().includes(query.trim().toLowerCase())),
    [items, query],
  );

  const select = (item: CommandMenuItem | undefined) => {
    if (!item) return;
    item.onSelect();
    onOpenChange(false);
    setQuery("");
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(index + 1, filtered.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      select(filtered[activeIndex]);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-24 translate-y-0 p-0" showCloseButton={false}>
        <DialogTitle className="sr-only">Paleta de comandos</DialogTitle>
        <DialogDescription className="sr-only">
          Busca acciones y selecciona con Enter
        </DialogDescription>
        <div className="flex items-center gap-2 border-b border-border px-4">
          <Search aria-hidden="true" className="size-4 text-muted-foreground" />
          <Input
            autoFocus
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            aria-label="Buscar comandos"
            className="h-11 border-0 bg-transparent px-0 focus-visible:ring-0 focus-visible:ring-offset-0"
          />
        </div>
        <div className="max-h-72 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="px-2 py-6 text-center text-sm text-muted-foreground">{emptyMessage}</p>
          ) : (
            <ul className="flex flex-col gap-0.5">
              {filtered.map((item, index) => {
                const Icon = item.icon;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        select(item);
                      }}
                      onMouseEnter={() => {
                        setActiveIndex(index);
                      }}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-sm px-2 py-2 text-left text-sm transition-colors",
                        index === activeIndex
                          ? "bg-accent text-accent-foreground"
                          : "text-foreground",
                      )}
                    >
                      {Icon ? <Icon aria-hidden="true" className="size-4 text-muted-foreground" /> : null}
                      <span className="flex-1">{item.label}</span>
                      {item.group ? (
                        <span className="text-xs text-muted-foreground">{item.group}</span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

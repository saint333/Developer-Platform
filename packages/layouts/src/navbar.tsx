"use client";

import { Button } from "@developer-platform/ui";
import { Menu } from "lucide-react";
import type { ReactNode } from "react";

export type NavbarProps = {
  title?: string;
  actions?: ReactNode;
  userMenu?: ReactNode;
  onOpenMobileNav: () => void;
};

export function Navbar({ title, actions, userMenu, onOpenMobileNav }: NavbarProps) {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:px-6">
      <Button
        variant="ghost"
        size="icon"
        className="md:hidden"
        aria-label="Abrir menú de navegación"
        onClick={onOpenMobileNav}
      >
        <Menu className="size-5" />
      </Button>
      {title ? <p className="truncate text-sm font-medium text-foreground">{title}</p> : null}
      <div className="ml-auto flex items-center gap-1">
        {actions}
        {userMenu}
      </div>
    </header>
  );
}

import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileText, Plus, Settings, User } from "lucide-react";
import { useState } from "react";

import { CommandMenu, type CommandMenuItem } from "../composed/command-menu";
import { ConfirmDialog } from "../composed/confirm-dialog";
import { Button } from "./button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "./dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "./dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "./sheet";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./tooltip";

const meta = {
  title: "Primitives/Overlays",
  parameters: { layout: "padded" },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

function DialogDemo() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button>Abrir diálogo</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invitar a un miembro</DialogTitle>
          <DialogDescription>
            Envía una invitación por correo para colaborar en el proyecto.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline">Cancelar</Button>
          <Button>Enviar invitación</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ConfirmDemo() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="destructive" onClick={() => setOpen(true)}>
        Eliminar proyecto
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="¿Eliminar el proyecto?"
        description="Esta acción es permanente y no se puede deshacer."
        confirmLabel="Eliminar"
        variant="destructive"
        onConfirm={() => setOpen(false)}
      />
    </>
  );
}

function SheetDemo() {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline">Abrir panel</Button>
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Detalles</SheetTitle>
          <SheetDescription>Información del recurso seleccionado.</SheetDescription>
        </SheetHeader>
        <p className="px-4 text-sm text-muted-foreground">
          El mismo componente se usa como drawer con <code>side=&quot;bottom&quot;</code>.
        </p>
      </SheetContent>
    </Sheet>
  );
}

const commandItems: CommandMenuItem[] = [
  { id: "new", label: "Nuevo proyecto", group: "Crear", icon: Plus, onSelect: () => undefined },
  { id: "docs", label: "Abrir documentación", group: "Ayuda", icon: FileText, onSelect: () => undefined },
  { id: "settings", label: "Ajustes de la cuenta", group: "Navegar", icon: Settings, onSelect: () => undefined },
  { id: "profile", label: "Ver perfil", group: "Navegar", icon: User, onSelect: () => undefined },
];

function CommandDemo() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Abrir paleta de comandos
      </Button>
      <CommandMenu open={open} onOpenChange={setOpen} items={commandItems} />
    </>
  );
}

export const Overlays: Story = {
  render: () => (
    <TooltipProvider>
      <div className="flex flex-wrap items-center gap-3">
        <DialogDemo />
        <ConfirmDemo />
        <SheetDemo />
        <CommandDemo />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="secondary">Acciones</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuLabel>Cuenta</DropdownMenuLabel>
            <DropdownMenuItem>Perfil</DropdownMenuItem>
            <DropdownMenuItem>Ajustes</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem>Cerrar sesión</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Añadir">
              <Plus className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Añadir elemento</TooltipContent>
        </Tooltip>
      </div>
    </TooltipProvider>
  ),
};

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { CommandMenu, type CommandMenuItem } from "./command-menu";

function createItems(): CommandMenuItem[] {
  return [
    { id: "project", label: "Nuevo proyecto", group: "Crear", onSelect: vi.fn() },
    { id: "client", label: "Nuevo cliente", group: "Crear", onSelect: vi.fn() },
    { id: "settings", label: "Abrir ajustes", group: "Navegar", onSelect: vi.fn() },
  ];
}

describe("CommandMenu", () => {
  it("filtra por texto y selecciona con Enter", async () => {
    const onOpenChange = vi.fn();
    const items = createItems();
    render(<CommandMenu open onOpenChange={onOpenChange} items={items} />);

    const input = screen.getByRole("textbox", { name: "Buscar comandos" });
    await userEvent.type(input, "cliente");
    expect(screen.getByText("Nuevo cliente")).toBeInTheDocument();
    expect(screen.queryByText("Nuevo proyecto")).not.toBeInTheDocument();

    await userEvent.keyboard("{Enter}");
    expect(items[1]?.onSelect).toHaveBeenCalledOnce();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("navega con las flechas y selecciona el elemento activo", async () => {
    const onOpenChange = vi.fn();
    const items = createItems();
    render(<CommandMenu open onOpenChange={onOpenChange} items={items} />);

    await userEvent.type(screen.getByRole("textbox", { name: "Buscar comandos" }), "nuevo");
    await userEvent.keyboard("{ArrowDown}{Enter}");

    expect(items[1]?.onSelect).toHaveBeenCalledOnce();
    expect(items[0]?.onSelect).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("muestra el mensaje vacío cuando no hay coincidencias", async () => {
    render(<CommandMenu open onOpenChange={() => undefined} items={createItems()} />);

    await userEvent.type(screen.getByRole("textbox", { name: "Buscar comandos" }), "inexistente");

    expect(screen.getByText("Sin resultados")).toBeInTheDocument();
  });
});

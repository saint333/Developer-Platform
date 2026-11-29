import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ConfirmDialog } from "./confirm-dialog";

describe("ConfirmDialog", () => {
  it("no muestra contenido cuando está cerrado", () => {
    render(
      <ConfirmDialog open={false} onOpenChange={vi.fn()} title="¿Eliminar?" onConfirm={vi.fn()} />,
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("llama a onConfirm y usa la etiqueta destructiva", async () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog
        open
        onOpenChange={vi.fn()}
        title="¿Eliminar el proyecto?"
        description="Es permanente."
        confirmLabel="Eliminar"
        variant="destructive"
        onConfirm={onConfirm}
      />,
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Es permanente.")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Eliminar" }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it("cancela cerrando el diálogo", async () => {
    const onOpenChange = vi.fn();
    render(
      <ConfirmDialog open onOpenChange={onOpenChange} title="¿Eliminar?" onConfirm={vi.fn()} />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

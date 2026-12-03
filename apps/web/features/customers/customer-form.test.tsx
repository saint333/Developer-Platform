import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { CustomerForm } from "./customer-form";

describe("CustomerForm", () => {
  it("valida código, nombre y correo", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<CustomerForm onSubmit={onSubmit} />);

    await userEvent.type(screen.getByLabelText(/Correo/), "no-es-correo");
    await userEvent.click(screen.getByRole("button", { name: "Crear cliente" }));

    expect(await screen.findByText("El código debe tener al menos 2 caracteres")).toBeInTheDocument();
    expect(screen.getByText("El nombre debe tener al menos 2 caracteres")).toBeInTheDocument();
    expect(screen.getByText("El correo no es válido")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("envía los campos opcionales vacíos como nulos", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<CustomerForm onSubmit={onSubmit} />);

    await userEvent.type(screen.getByLabelText(/Código/), "CLI-001");
    await userEvent.type(screen.getByLabelText(/Nombre/), "María López");
    await userEvent.click(screen.getByRole("button", { name: "Crear cliente" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        code: "CLI-001",
        name: "María López",
        taxId: null,
        email: null,
        phone: null,
        address: null,
      });
    });
  });
});

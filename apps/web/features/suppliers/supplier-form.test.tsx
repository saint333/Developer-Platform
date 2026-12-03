import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { SupplierForm } from "./supplier-form";

describe("SupplierForm", () => {
  it("valida código, nombre y correo", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<SupplierForm onSubmit={onSubmit} />);

    await userEvent.type(screen.getByLabelText(/Correo/), "no-es-correo");
    await userEvent.click(screen.getByRole("button", { name: "Crear proveedor" }));

    expect(await screen.findByText("El código debe tener al menos 2 caracteres")).toBeInTheDocument();
    expect(screen.getByText("El nombre debe tener al menos 2 caracteres")).toBeInTheDocument();
    expect(screen.getByText("El correo no es válido")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("envía los campos opcionales vacíos como nulos", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<SupplierForm onSubmit={onSubmit} />);

    await userEvent.type(screen.getByLabelText(/Código/), "PROV-001");
    await userEvent.type(screen.getByLabelText(/Nombre/), "Suministros García");
    await userEvent.click(screen.getByRole("button", { name: "Crear proveedor" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        code: "PROV-001",
        name: "Suministros García",
        taxId: null,
        contactName: null,
        email: null,
        phone: null,
        address: null,
      });
    });
  });
});

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ProductForm } from "./product-form";

describe("ProductForm", () => {
  it("muestra errores de validación y no envía datos incorrectos", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ProductForm categories={[]} onSubmit={onSubmit} />);

    await userEvent.click(screen.getByRole("button", { name: "Crear producto" }));

    expect(await screen.findByText("El SKU debe tener al menos 2 caracteres")).toBeInTheDocument();
    expect(screen.getByText("El nombre debe tener al menos 2 caracteres")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("envía el producto con precio numérico y sin coste ni categoría opcionales", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ProductForm categories={[]} onSubmit={onSubmit} />);

    await userEvent.type(screen.getByLabelText(/SKU/), "CAM-001");
    await userEvent.type(screen.getByLabelText(/Nombre/), "Camiseta básica");
    await userEvent.type(screen.getByLabelText(/Precio/), "19.99");
    await userEvent.click(screen.getByRole("button", { name: "Crear producto" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        sku: "CAM-001",
        name: "Camiseta básica",
        description: null,
        price: 19.99,
        cost: null,
        categoryId: null,
      });
    });
  });
});

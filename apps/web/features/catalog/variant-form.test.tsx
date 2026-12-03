import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { Variant } from "./variants-types";
import { VariantForm } from "./variant-form";

const variant: Variant = {
  id: "2a6d1f5e-6f0a-4a1e-9d7c-2f5c3b8a1d10",
  productId: "7f4a2b1c-3d4e-4f50-8a9b-0c1d2e3f4a5b",
  sku: "CAM-001-M-RJ",
  name: "Talla M, rojo",
  price: "21.99",
  isActive: true,
  createdAt: "2026-12-02T10:00:00.000Z",
  updatedAt: "2026-12-02T10:00:00.000Z",
};

describe("VariantForm", () => {
  it("valida producto, SKU y nombre antes de enviar", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<VariantForm products={[]} onSubmit={onSubmit} />);

    await userEvent.click(screen.getByRole("button", { name: "Crear variante" }));

    expect(await screen.findByText("Selecciona un producto")).toBeInTheDocument();
    expect(screen.getByText("El SKU debe tener al menos 2 caracteres")).toBeInTheDocument();
    expect(screen.getByText("El nombre es obligatorio")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("envía el precio numérico al editar una variante", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<VariantForm products={[]} initial={variant} onSubmit={onSubmit} />);

    const price = screen.getByLabelText(/Precio/);
    await userEvent.clear(price);
    await userEvent.type(price, "24.5");
    await userEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        productId: variant.productId,
        sku: variant.sku,
        name: variant.name,
        price: 24.5,
      });
    });
  });

  it("envía precio nulo cuando se deja vacío para heredar el del producto", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<VariantForm products={[]} initial={variant} onSubmit={onSubmit} />);

    await userEvent.clear(screen.getByLabelText(/Precio/));
    await userEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        productId: variant.productId,
        sku: variant.sku,
        name: variant.name,
        price: null,
      });
    });
  });
});

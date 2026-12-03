import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { SaleForm } from "./sale-form";

// jsdom no implementa las APIs de puntero y scroll que usa Radix Select.
Element.prototype.hasPointerCapture = () => false;
Element.prototype.releasePointerCapture = () => undefined;
Element.prototype.scrollIntoView = () => undefined;

const references = {
  customers: [],
  warehouses: [],
  products: [],
};

describe("SaleForm", () => {
  it("valida el número y exige almacén, producto y al menos una línea", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const onUpdate = vi.fn().mockResolvedValue(undefined);
    render(<SaleForm {...references} onSubmit={onSubmit} onUpdate={onUpdate} />);

    await userEvent.type(screen.getByLabelText(/Número/), "AB");
    await userEvent.click(screen.getByRole("button", { name: "Crear borrador" }));

    expect(await screen.findByText("El número debe tener al menos 3 caracteres")).toBeInTheDocument();
    expect(screen.getByText("Selecciona un almacén")).toBeInTheDocument();
    expect(screen.getByText("Selecciona un producto")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it("no permite quitar la única línea", () => {
    render(<SaleForm {...references} onSubmit={vi.fn()} onUpdate={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Quitar" })).toBeDisabled();
  });

  it("envía cliente nulo en mostrador y cantidades y precios como números", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const onUpdate = vi.fn().mockResolvedValue(undefined);
    render(
      <SaleForm
        customers={[]}
        warehouses={[{ id: "wh-1", code: "CEN", name: "Central" } as never]}
        products={[{ id: "prod-1", sku: "SKU-1", name: "Camiseta" } as never]}
        onSubmit={onSubmit}
        onUpdate={onUpdate}
      />,
    );

    await userEvent.type(screen.getByLabelText(/Número/), "VTA-0001");
    await userEvent.click(screen.getByRole("combobox", { name: "Almacén" }));
    await userEvent.click(await screen.findByRole("option", { name: /Central/ }));
    await userEvent.click(screen.getByRole("combobox", { name: "Producto de la línea 1" }));
    await userEvent.click(await screen.findByRole("option", { name: /Camiseta/ }));
    await userEvent.clear(screen.getByLabelText("Cantidad de la línea 1"));
    await userEvent.type(screen.getByLabelText("Cantidad de la línea 1"), "2");
    await userEvent.type(screen.getByLabelText("Precio de la línea 1"), "19.9");
    await userEvent.click(screen.getByRole("button", { name: "Crear borrador" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        number: "VTA-0001",
        customerId: null,
        warehouseId: "wh-1",
        notes: null,
        lines: [{ productId: "prod-1", quantity: 2, unitPrice: 19.9 }],
      });
    });
    expect(onUpdate).not.toHaveBeenCalled();
  });
});

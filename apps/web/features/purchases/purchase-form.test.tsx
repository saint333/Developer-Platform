import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { PurchaseForm } from "./purchase-form";

// jsdom no implementa las APIs de puntero y scroll que usa Radix Select.
Element.prototype.hasPointerCapture = () => false;
Element.prototype.releasePointerCapture = () => undefined;
Element.prototype.scrollIntoView = () => undefined;

const references = {
  suppliers: [],
  warehouses: [],
  products: [],
};

describe("PurchaseForm", () => {
  it("valida el número y exige al menos una línea completa", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const onUpdate = vi.fn().mockResolvedValue(undefined);
    render(<PurchaseForm {...references} onSubmit={onSubmit} onUpdate={onUpdate} />);

    await userEvent.type(screen.getByLabelText(/Número/), "AB");
    await userEvent.click(screen.getByRole("button", { name: "Crear borrador" }));

    expect(await screen.findByText("El número debe tener al menos 3 caracteres")).toBeInTheDocument();
    expect(screen.getByText("Selecciona un proveedor")).toBeInTheDocument();
    expect(screen.getByText("Selecciona un almacén")).toBeInTheDocument();
    expect(screen.getByText("Selecciona un producto")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it("no permite quitar la única línea", () => {
    render(<PurchaseForm {...references} onSubmit={vi.fn()} onUpdate={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Quitar" })).toBeDisabled();
  });

  it("envía las cantidades y costes como números y las notas vacías como nulas", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const onUpdate = vi.fn().mockResolvedValue(undefined);
    render(
      <PurchaseForm
        suppliers={[{ id: "sup-1", code: "PROV-001", name: "Suministros García" } as never]}
        warehouses={[{ id: "wh-1", code: "CEN", name: "Central" } as never]}
        products={[{ id: "prod-1", sku: "SKU-1", name: "Tornillo" } as never]}
        onSubmit={onSubmit}
        onUpdate={onUpdate}
      />,
    );

    await userEvent.type(screen.getByLabelText(/Número/), "CMP-0001");
    await userEvent.click(screen.getByRole("combobox", { name: "Proveedor" }));
    await userEvent.click(await screen.findByRole("option", { name: /Suministros García/ }));
    await userEvent.click(screen.getByRole("combobox", { name: "Almacén" }));
    await userEvent.click(await screen.findByRole("option", { name: /Central/ }));
    await userEvent.click(screen.getByRole("combobox", { name: "Producto de la línea 1" }));
    await userEvent.click(await screen.findByRole("option", { name: /Tornillo/ }));
    await userEvent.clear(screen.getByLabelText("Cantidad de la línea 1"));
    await userEvent.type(screen.getByLabelText("Cantidad de la línea 1"), "5");
    await userEvent.type(screen.getByLabelText("Coste de la línea 1"), "2.5");
    await userEvent.click(screen.getByRole("button", { name: "Crear borrador" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        number: "CMP-0001",
        supplierId: "sup-1",
        warehouseId: "wh-1",
        notes: null,
        lines: [{ productId: "prod-1", quantity: 5, unitCost: 2.5 }],
      });
    });
    expect(onUpdate).not.toHaveBeenCalled();
  });
});

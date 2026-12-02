import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createMovement } from "./api";
import { MovementForm } from "./movement-form";

const request = vi.fn();

vi.mock("../auth/auth-provider", () => ({
  useAuth: () => ({ request }),
}));

vi.mock("./api", () => ({
  createMovement: vi.fn().mockResolvedValue({ id: "m1" }),
}));

const productId = "11111111-1111-4111-8111-111111111111";
const warehouseId = "22222222-2222-4222-8222-222222222222";

function renderForm() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MovementForm />
    </QueryClientProvider>,
  );
}

describe("MovementForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("no envía una cantidad igual a cero", async () => {
    renderForm();
    await userEvent.type(screen.getByLabelText(/ID del producto/), productId);
    await userEvent.type(screen.getByLabelText(/ID del almacén/), warehouseId);
    await userEvent.clear(screen.getByLabelText(/Cantidad/));
    await userEvent.type(screen.getByLabelText(/Cantidad/), "0");
    await userEvent.click(screen.getByRole("button", { name: "Registrar movimiento" }));

    expect(await screen.findByText("La cantidad no puede ser cero")).toBeInTheDocument();
    expect(createMovement).not.toHaveBeenCalled();
  });

  it("envía la entrada con una clave de idempotencia", async () => {
    renderForm();
    await userEvent.type(screen.getByLabelText(/ID del producto/), productId);
    await userEvent.type(screen.getByLabelText(/ID del almacén/), warehouseId);
    await userEvent.clear(screen.getByLabelText(/Cantidad/));
    await userEvent.type(screen.getByLabelText(/Cantidad/), "5");
    await userEvent.click(screen.getByRole("button", { name: "Registrar movimiento" }));

    await waitFor(() => {
      expect(createMovement).toHaveBeenCalledTimes(1);
    });
    const [, payload] = vi.mocked(createMovement).mock.calls[0] ?? [];
    expect(payload).toMatchObject({
      productId,
      warehouseId,
      type: "IN",
      quantity: 5,
      reason: null,
    });
    expect(payload?.idempotencyKey).toMatch(/^mov-/);
  });
});

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ReportOverview } from "./report-overview";

const request = vi.fn();

vi.mock("../auth/auth-provider", () => ({
  useAuth: () => ({ request }),
}));

const overview = {
  period: { from: "2026-11-02T00:00:00.000Z", to: "2026-12-02T23:59:59.999Z" },
  sales: { count: 12, units: 34, revenue: "4250.00" },
  purchases: { count: 3, units: 120, cost: "1890.00" },
  stock: { totalUnits: 210, productCount: 18, warehouseCount: 2 },
};

function renderOverview() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ReportOverview />
    </QueryClientProvider>,
  );
}

describe("ReportOverview", () => {
  beforeEach(() => {
    request.mockReset();
    request.mockResolvedValue(overview);
  });

  it("muestra las cifras del resumen en tarjetas", async () => {
    renderOverview();

    expect(await screen.findByText("Ventas confirmadas")).toBeInTheDocument();
    // Intl usa un espacio no separable entre el importe y el símbolo.
    expect(screen.getByText(/^4250,00\s€$/)).toBeInTheDocument();
    expect(screen.getByText(/^1890,00\s€$/)).toBeInTheDocument();
    expect(screen.getByText("210 uds")).toBeInTheDocument();
    expect(screen.getByText("18")).toBeInTheDocument();
  });

  it("pide el resumen con un rango ISO al cambiar de periodo", async () => {
    renderOverview();
    await screen.findByText("Ventas confirmadas");

    await userEvent.click(screen.getByRole("button", { name: "Año en curso" }));

    const startOfYear = new Date(new Date().getFullYear(), 0, 1).toISOString();
    await waitFor(() => {
      const lastPath = request.mock.calls.at(-1)?.[0] as string;
      expect(lastPath).toContain(`from=${encodeURIComponent(startOfYear)}`);
    });
  });
});

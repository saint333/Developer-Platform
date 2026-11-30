import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AreaChart, DonutChart, LineChart, PieChart } from "./charts";

const data = [{ month: "Ene", visitas: 10 }];
const series = [{ key: "visitas", label: "Visitas" }];

describe("charts", () => {
  it("muestra el estado vacío cuando no hay datos", () => {
    render(<LineChart data={[]} xKey="month" series={series} emptyMessage="Sin visitas" />);

    expect(screen.getByRole("status")).toHaveTextContent("Sin visitas");
  });

  it("usa el mensaje por defecto en el estado vacío de AreaChart", () => {
    render(<AreaChart data={[]} xKey="month" series={series} />);

    expect(screen.getByRole("status")).toHaveTextContent("Sin datos para mostrar");
  });

  it("muestra el estado vacío en PieChart y DonutChart", () => {
    const { unmount } = render(<PieChart data={[]} emptyMessage="Nada" />);
    expect(screen.getByRole("status")).toHaveTextContent("Nada");
    unmount();

    render(<DonutChart data={[]} emptyMessage="Nada" />);
    expect(screen.getByRole("status")).toHaveTextContent("Nada");
  });

  it("no renderiza el estado vacío cuando hay datos", () => {
    render(<AreaChart data={data} xKey="month" series={series} height={120} />);

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});

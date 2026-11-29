import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ColumnDef } from "@tanstack/react-table";
import { describe, expect, it } from "vitest";

import { DataTable } from "./data-table";

type Item = { id: string; name: string; total: number };

const columns: ColumnDef<Item>[] = [
  { accessorKey: "name", header: "Nombre" },
  { accessorKey: "total", header: "Total" },
];

const data: Item[] = [
  { id: "1", name: "Ada", total: 30 },
  { id: "2", name: "Alan", total: 10 },
];

describe("DataTable", () => {
  it("renderiza cabeceras y filas", () => {
    render(<DataTable columns={columns} data={data} caption="Miembros" />);

    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByText("Miembros")).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Ada" })).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(3);
  });

  it("muestra el estado vacío", () => {
    render(<DataTable columns={columns} data={[]} emptyMessage="Sin registros" />);

    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByText("Sin registros")).toBeInTheDocument();
  });

  it("muestra el estado de carga", () => {
    render(<DataTable columns={columns} data={[]} isLoading />);

    expect(screen.getByText("Cargando tabla")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("ordena al pulsar la cabecera", async () => {
    render(<DataTable columns={columns} data={data} />);

    await userEvent.click(screen.getByRole("button", { name: "Nombre" }));

    const cells = screen.getAllByRole("cell").map((cell) => cell.textContent);
    expect(cells.indexOf("Ada")).toBeLessThan(cells.indexOf("Alan"));
  });

  it("no ordena cuando enableSorting es false", () => {
    render(<DataTable columns={columns} data={data} enableSorting={false} />);

    expect(screen.queryByRole("button", { name: "Nombre" })).not.toBeInTheDocument();
  });
});

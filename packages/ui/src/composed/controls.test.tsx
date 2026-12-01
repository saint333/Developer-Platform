import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { FilterPanel } from "./filter-panel";
import { SearchBar } from "./search-bar";

function SearchHarness({ onSubmit }: { onSubmit: (value: string) => void }) {
  const [value, setValue] = useState("");

  return (
    <SearchBar
      value={value}
      onValueChange={setValue}
      placeholder="Buscar proyectos…"
      onSubmit={onSubmit}
    />
  );
}

describe("SearchBar", () => {
  it("actualiza el valor, lo limpia y envía con Enter", async () => {
    const onSubmit = vi.fn();
    render(<SearchHarness onSubmit={onSubmit} />);

    const input = screen.getByRole("searchbox", { name: "Buscar proyectos…" });
    await userEvent.type(input, "design system");
    expect(input).toHaveValue("design system");

    await userEvent.clear(input);
    await userEvent.type(input, "design system{Enter}");
    expect(onSubmit).toHaveBeenCalledWith("design system");

    await userEvent.type(input, "!");
    await userEvent.click(screen.getByRole("button", { name: "Limpiar búsqueda" }));
    expect(input).toHaveValue("");
  });

  it("no muestra el botón de limpiar sin texto", () => {
    render(<SearchHarness onSubmit={vi.fn()} />);

    expect(screen.queryByRole("button", { name: "Limpiar búsqueda" })).not.toBeInTheDocument();
  });
});

describe("FilterPanel", () => {
  it("deshabilita el reset sin filtros activos y lo habilita con filtros", () => {
    const onReset = vi.fn();
    const { rerender } = render(
      <FilterPanel onReset={onReset}>
        <p>Contenido</p>
      </FilterPanel>,
    );

    expect(screen.getByRole("button", { name: "Limpiar" })).toBeDisabled();

    rerender(
      <FilterPanel onReset={onReset} activeCount={2}>
        <p>Contenido</p>
      </FilterPanel>,
    );

    expect(screen.getByRole("button", { name: "Limpiar" })).toBeEnabled();
    expect(screen.getByText("2")).toBeInTheDocument();
  });
});

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Button } from "./button";

describe("Button", () => {
  it("renderiza el contenido y responde al click", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Guardar</Button>);

    await userEvent.click(screen.getByRole("button", { name: "Guardar" }));

    expect(onClick).toHaveBeenCalledOnce();
  });

  it("se deshabilita y marca aria-busy mientras carga", () => {
    render(<Button isLoading>Guardando</Button>);

    const button = screen.getByRole("button", { name: /guardando/i });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(screen.getByText("Cargando")).toBeInTheDocument();
  });

  it("respeta la variante y el tamaño", () => {
    render(
      <Button variant="destructive" size="sm">
        Eliminar
      </Button>,
    );

    expect(screen.getByRole("button", { name: "Eliminar" })).toHaveClass("bg-destructive", "h-8");
  });

  it("renderiza el hijo cuando asChild", () => {
    render(
      <Button asChild>
        <a href="/docs">Documentación</a>
      </Button>,
    );

    expect(screen.getByRole("link", { name: "Documentación" })).toHaveAttribute("href", "/docs");
  });
});

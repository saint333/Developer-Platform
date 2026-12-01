import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { BreadcrumbNavigation } from "./breadcrumb-navigation";

describe("BreadcrumbNavigation", () => {
  it("renderiza enlaces y marca el último elemento como página actual", () => {
    render(
      <BreadcrumbNavigation
        items={[
          { label: "Inicio", href: "/" },
          { label: "Proyectos", href: "/projects" },
          { label: "Design System" },
        ]}
      />,
    );

    expect(screen.getByRole("navigation", { name: "Ruta de navegación" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Inicio" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "Proyectos" })).toHaveAttribute("href", "/projects");
    expect(screen.getByText("Design System")).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("link", { name: "Design System" })).not.toBeInTheDocument();
  });

  it("no convierte en enlace el último elemento aunque tenga href", () => {
    render(
      <BreadcrumbNavigation items={[{ label: "Inicio", href: "/" }, { label: "Actual", href: "/now" }]} />,
    );

    expect(screen.getByText("Actual")).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("link", { name: "Actual" })).not.toBeInTheDocument();
  });
});

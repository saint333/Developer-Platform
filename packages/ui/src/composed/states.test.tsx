import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Button } from "../primitives/button";
import { BreadcrumbNavigation } from "./breadcrumb-navigation";
import { EmptyState } from "./empty-state";
import { ErrorState } from "./error-state";
import { LoadingState } from "./loading-state";
import { PageHeader } from "./page-header";

describe("PageHeader", () => {
  it("renderiza título, descripción, migas y acciones", () => {
    render(
      <PageHeader
        title="Proyectos"
        description="Gestiona los proyectos de tu organización."
        breadcrumbs={<BreadcrumbNavigation items={[{ label: "Inicio", href: "/" }, { label: "Proyectos" }]} />}
        actions={<Button>Nuevo proyecto</Button>}
      />,
    );

    expect(screen.getByRole("heading", { level: 1, name: "Proyectos" })).toBeInTheDocument();
    expect(screen.getByText("Gestiona los proyectos de tu organización.")).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Ruta de navegación" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nuevo proyecto" })).toBeInTheDocument();
  });
});

describe("EmptyState", () => {
  it("muestra título, descripción y acción", () => {
    render(
      <EmptyState
        title="Sin proyectos"
        description="Crea tu primer proyecto."
        action={<Button>Crear proyecto</Button>}
      />,
    );

    expect(screen.getByText("Sin proyectos")).toBeInTheDocument();
    expect(screen.getByText("Crea tu primer proyecto.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Crear proyecto" })).toBeInTheDocument();
  });
});

describe("ErrorState", () => {
  it("anuncia el error y ejecuta el reintento", async () => {
    const onRetry = vi.fn();
    render(<ErrorState onRetry={onRetry} />);

    expect(screen.getByRole("alert")).toHaveTextContent("Algo salió mal");

    await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});

describe("LoadingState", () => {
  it("expone el estado de carga a lectores de pantalla", () => {
    render(<LoadingState rows={2} label="Cargando proyectos" />);

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Cargando proyectos");
    expect(status.querySelectorAll("div[aria-hidden='true']")).toHaveLength(6);
  });
});

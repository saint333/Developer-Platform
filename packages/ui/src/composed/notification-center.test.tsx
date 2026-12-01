import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { NotificationCenter } from "./notification-center";

const notifications = [
  { id: "1", title: "Nuevo miembro", description: "Ada se unió al equipo." },
  { id: "2", title: "Despliegue completado", read: true },
];

describe("NotificationCenter", () => {
  it("muestra el contador de no leídas y el listado al abrir", async () => {
    render(<NotificationCenter notifications={notifications} />);

    const trigger = screen.getByRole("button", { name: "Notificaciones" });
    expect(trigger).toHaveTextContent("1");

    await userEvent.click(trigger);
    expect(await screen.findByText("Nuevo miembro")).toBeInTheDocument();
    expect(screen.getByText("Despliegue completado")).toBeInTheDocument();
    expect(screen.getByLabelText("No leída")).toBeInTheDocument();
  });

  it("marca todas como leídas desde la acción del encabezado", async () => {
    const onMarkAllRead = vi.fn();
    render(<NotificationCenter notifications={notifications} onMarkAllRead={onMarkAllRead} />);

    await userEvent.click(screen.getByRole("button", { name: "Notificaciones" }));
    await userEvent.click(await screen.findByRole("button", { name: "Marcar como leídas" }));

    expect(onMarkAllRead).toHaveBeenCalledOnce();
  });

  it("muestra el estado vacío y no ofrece marcar como leídas", async () => {
    const onMarkAllRead = vi.fn();
    render(
      <NotificationCenter
        notifications={[]}
        onMarkAllRead={onMarkAllRead}
        emptyMessage="Todo al día"
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Notificaciones" }));

    expect(await screen.findByText("Todo al día")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Marcar como leídas" })).not.toBeInTheDocument();
  });

  it("limita el contador visible a 9+", () => {
    render(
      <NotificationCenter
        notifications={Array.from({ length: 12 }, (_, index) => ({
          id: String(index),
          title: `Notificación ${String(index)}`,
        }))}
      />,
    );

    expect(screen.getByRole("button", { name: "Notificaciones" })).toHaveTextContent("9+");
  });
});

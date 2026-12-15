import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

const requestPasswordReset = vi.fn();
const confirmPasswordReset = vi.fn();

vi.mock("./api", () => ({ requestPasswordReset, confirmPasswordReset }));

const { ForgotPasswordForm } = await import("./forgot-password-form");
const { ResetPasswordForm } = await import("./reset-password-form");

describe("ForgotPasswordForm", () => {
  it("pide el enlace y muestra una respuesta neutra", async () => {
    requestPasswordReset.mockReset();
    requestPasswordReset.mockResolvedValue(undefined);
    render(<ForgotPasswordForm />);

    await userEvent.type(screen.getByLabelText("Correo"), "ana@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Enviar enlace" }));

    await waitFor(() => {
      expect(requestPasswordReset).toHaveBeenCalledWith("ana@example.com");
    });
    expect(await screen.findByText(/Si existe una cuenta con ese correo/)).toBeTruthy();
  });

  it("un correo mal formado no llega al servidor", async () => {
    requestPasswordReset.mockReset();
    render(<ForgotPasswordForm />);

    await userEvent.type(screen.getByLabelText("Correo"), "sin-arroba");
    await userEvent.click(screen.getByRole("button", { name: "Enviar enlace" }));

    expect(await screen.findByText("Introduce un correo válido")).toBeTruthy();
    expect(requestPasswordReset).not.toHaveBeenCalled();
  });
});

describe("ResetPasswordForm", () => {
  it("envía la contraseña nueva con el token del enlace", async () => {
    confirmPasswordReset.mockReset();
    confirmPasswordReset.mockResolvedValue(undefined);
    render(<ResetPasswordForm token="token-valido" />);

    await userEvent.type(screen.getByLabelText("Contraseña"), "Clave12345");
    await userEvent.type(screen.getByLabelText("Repite la contraseña"), "Clave12345");
    await userEvent.click(screen.getByRole("button", { name: "Guardar contraseña" }));

    await waitFor(() => {
      expect(confirmPasswordReset).toHaveBeenCalledWith("token-valido", "Clave12345");
    });
    expect(await screen.findByText(/Contraseña actualizada/)).toBeTruthy();
  });

  it("sin token avisa y deja el botón deshabilitado", () => {
    render(<ResetPasswordForm token="" />);

    expect(screen.getByText(/Falta el enlace de recuperación/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Guardar contraseña" })).toHaveProperty(
      "disabled",
      true,
    );
  });

  it("no envía si las contraseñas no coinciden", async () => {
    confirmPasswordReset.mockReset();
    render(<ResetPasswordForm token="token-valido" />);

    await userEvent.type(screen.getByLabelText("Contraseña"), "Clave12345");
    await userEvent.type(screen.getByLabelText("Repite la contraseña"), "OtraClave12345");
    await userEvent.click(screen.getByRole("button", { name: "Guardar contraseña" }));

    expect(await screen.findByText("Las contraseñas no coinciden")).toBeTruthy();
    expect(confirmPasswordReset).not.toHaveBeenCalled();
  });
});

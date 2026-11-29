import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Input } from "../primitives/input";
import { FormField } from "./form-field";

describe("FormField", () => {
  it("asocia label, descripción e id al control", () => {
    render(
      <FormField id="email" label="Correo" description="Solo correos corporativos.">
        <Input />
      </FormField>,
    );

    const input = screen.getByLabelText(/correo/i);
    expect(input).toHaveAttribute("id", "email");
    expect(input).toHaveAttribute("aria-describedby", "email-description");
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(screen.getByText("Solo correos corporativos.")).toHaveAttribute("id", "email-description");
  });

  it("marca el control como inválido y anuncia el error", () => {
    render(
      <FormField id="slug" label="Identificador" error="Ya existe.">
        <Input />
      </FormField>,
    );

    const input = screen.getByLabelText(/identificador/i);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-describedby", "slug-error");
    expect(screen.getByRole("alert")).toHaveTextContent("Ya existe.");
  });
});

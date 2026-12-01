import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { DateRangePicker } from "./date-range-picker";

describe("DateRangePicker", () => {
  it("muestra el rango seleccionado con formato local", () => {
    render(
      <DateRangePicker
        value={{ from: new Date(2026, 0, 5), to: new Date(2026, 0, 10) }}
      />,
    );

    expect(screen.getByRole("button", { name: /05 ene 2026 – 10 ene 2026/ })).toBeEnabled();
  });

  it("usa el placeholder sin rango y respeta disabled", () => {
    render(<DateRangePicker placeholder="Elige fechas" disabled />);

    const trigger = screen.getByRole("button", { name: /Elige fechas/ });
    expect(trigger).toBeDisabled();
  });
});

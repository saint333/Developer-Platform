import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ThemeProvider, useTheme } from "./theme-provider";
import { ThemeToggle } from "./theme-toggle";

function ThemeProbe() {
  const { theme, resolvedTheme } = useTheme();

  return (
    <span>
      {theme}:{resolvedTheme}
    </span>
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute("data-theme");
});

describe("ThemeToggle", () => {
  it("refleja el tema oscuro resuelto cuando el tema es system", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockImplementation((query: string) => ({
        matches: true,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    );

    render(
      <ThemeProvider defaultTheme="system" storageKey={null}>
        <ThemeProbe />
        <ThemeToggle />
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("system:dark")).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "Cambiar tema" }).querySelector(".lucide-moon")).not.toBeNull();
  });
});

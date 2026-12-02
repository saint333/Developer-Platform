import type { Meta, StoryObj } from "@storybook/react-vite";

import { Badge } from "../primitives/badge";
import { Button } from "../primitives/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../primitives/card";
import { ThemeToggle } from "../theme/theme-toggle";

const colors = [
  "background",
  "foreground",
  "card",
  "card-foreground",
  "primary",
  "primary-foreground",
  "secondary",
  "secondary-foreground",
  "muted",
  "muted-foreground",
  "accent",
  "accent-foreground",
  "destructive",
  "success",
  "warning",
  "info",
  "border",
  "input",
  "ring",
];

const meta = {
  title: "Foundations/Tokens",
  parameters: { layout: "padded" },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const Colors: Story = {
  render: () => (
    <div className="flex flex-col gap-6">
      <p className="max-w-xl text-sm text-muted-foreground">
        Todos los componentes consumen estas variables. Cambiar la paleta de un proyecto es
        redefinir sus valores, sin tocar componentes.
      </p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {colors.map((token) => (
          <li key={token} className="overflow-hidden rounded-lg border border-border">
            <div className="h-16" style={{ backgroundColor: `var(--${token})` }} />
            <code className="block bg-card px-3 py-2 text-xs text-card-foreground">
              --{token}
            </code>
          </li>
        ))}
      </ul>
    </div>
  ),
};

export const RadiiAndShadows: Story = {
  render: () => (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-4">
        {(["sm", "md", "lg"] as const).map((radius) => (
          <div key={radius} className="flex flex-col items-center gap-2">
            <div
              className="size-20 border border-border bg-card"
              style={{ borderRadius: `var(--radius-${radius})` }}
            />
            <code className="text-xs text-muted-foreground">radius-{radius}</code>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-4">
        {(["sm", "md"] as const).map((shadow) => (
          <div
            key={shadow}
            className="flex size-32 items-center justify-center rounded-lg bg-card"
            style={{ boxShadow: `var(--shadow-${shadow})` }}
          >
            <code className="text-xs text-muted-foreground">shadow-{shadow}</code>
          </div>
        ))}
      </div>
    </div>
  ),
};

export const TypographySpacingAndMotion: Story = {
  name: "Typography, spacing and motion",
  render: () => (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-foreground">Tipografía</h2>
        <p style={{ fontFamily: "var(--font-sans)" }} className="text-sm text-muted-foreground">
          Texto de interfaz con <code>--font-sans</code>.
        </p>
        <p style={{ fontFamily: "var(--font-mono)" }} className="text-sm text-muted-foreground">
          Código y datos con <code>--font-mono</code>.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-foreground">Espaciado</h2>
        <div className="flex flex-col gap-1.5">
          {([1, 2, 3, 4, 6, 8] as const).map((space) => (
            <div key={space} className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="h-3 rounded-sm bg-primary"
                style={{ width: `var(--space-${String(space)})` }}
              />
              <code className="text-xs text-muted-foreground">--space-{space}</code>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-foreground">Breakpoints y movimiento</h2>
        <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
          <li><code>--breakpoint-md</code>: 768px</li>
          <li><code>--breakpoint-lg</code>: 1024px</li>
          <li><code>--duration-fast</code>: 150ms</li>
          <li><code>--duration-base</code>: 200ms</li>
          <li><code>--ease-standard</code>: cubic-bezier(0.2, 0, 0, 1)</li>
        </ul>
      </section>
    </div>
  ),
};

/**
 * Muestra Light y Dark a la vez. Cada panel fija su `data-theme`, así que los mismos
 * componentes se comparan sin cambiar el tema global de Storybook.
 */
export const LightAndDarkSideBySide: Story = {
  name: "Light and Dark side by side",
  render: () => (
    <div className="grid gap-4 md:grid-cols-2">
      {(["light", "dark"] as const).map((mode) => (
        <div
          key={mode}
          data-theme={mode}
          className="flex flex-col gap-4 rounded-lg border border-border bg-background p-4 text-foreground"
        >
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{mode}</p>
          <Card>
            <CardHeader>
              <CardTitle>Tarjeta</CardTitle>
              <CardDescription>Superficie, texto y borde semánticos.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-2">
              <Button>Principal</Button>
              <Button variant="secondary">Secundario</Button>
              <Button variant="destructive">Eliminar</Button>
              <Badge>Activo</Badge>
            </CardContent>
          </Card>
        </div>
      ))}
    </div>
  ),
};

export const ThemeModes: Story = {
  name: "Theme modes",
  render: () => (
    <div className="flex max-w-xl flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Cambia entre Light, Dark y System desde la barra de herramientas de Storybook o con
          este control.
        </p>
        <ThemeToggle />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-border bg-card p-4 text-card-foreground">
          <p className="text-sm font-medium">Superficie</p>
          <p className="text-xs text-muted-foreground">Card, borde y texto semánticos.</p>
        </div>
        <div className="rounded-lg bg-primary p-4 text-primary-foreground">
          <p className="text-sm font-medium">Acción principal</p>
          <p className="text-xs opacity-80">Primary y su foreground.</p>
        </div>
      </div>
    </div>
  ),
};

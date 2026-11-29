import type { Meta, StoryObj } from "@storybook/react-vite";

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

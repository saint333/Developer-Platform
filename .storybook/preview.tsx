import type { Preview } from "@storybook/react-vite";

import { ThemeProvider, type Theme } from "@developer-platform/ui";
import "@developer-platform/ui/styles.css";

const preview: Preview = {
  decorators: [
    (Story, context) => (
      <ThemeProvider defaultTheme={context.globals.theme as Theme} storageKey={null}>
        <div className="min-h-32 bg-background p-6 text-foreground">
          <Story />
        </div>
      </ThemeProvider>
    ),
  ],
  globalTypes: {
    theme: {
      description: "Tema del Design System",
      toolbar: {
        title: "Tema",
        icon: "mirror",
        items: [
          { value: "light", title: "Light" },
          { value: "dark", title: "Dark" },
          { value: "system", title: "System" },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: {
    theme: "light",
  },
  parameters: {
    layout: "fullscreen",
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
  },
};

export default preview;

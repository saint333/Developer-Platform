import type { StorybookConfig } from "@storybook/react-vite";

/**
 * Un solo Storybook para todo el Design System. Las historias viven junto al
 * componente, dentro de cada paquete.
 */
const config: StorybookConfig = {
  stories: [
    "../packages/ui/src/**/*.stories.@(ts|tsx)",
    "../packages/layouts/src/**/*.stories.@(ts|tsx)",
  ],
  addons: ["@storybook/addon-docs"],
  framework: {
    name: "@storybook/react-vite",
    options: {},
  },
  core: {
    disableTelemetry: true,
  },
  typescript: {
    check: false,
  },
};

export default config;

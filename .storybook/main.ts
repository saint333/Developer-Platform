import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import type { StorybookConfig } from "@storybook/react-vite";
import type { Alias } from "vite";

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
  // Storybook consume las fuentes para mantener el hot reload; el artefacto publicado
  // es `dist` y lo valida el proyecto independiente de consumo.
  viteFinal: (config) => {
    const root = dirname(fileURLToPath(import.meta.url));
    const uiSrc = resolve(root, "../packages/ui/src");
    const layoutsSrc = resolve(root, "../packages/layouts/src");
    const sourceAliases: Alias[] = [
      { find: /^@saint333\/ui\/styles\.css$/, replacement: resolve(uiSrc, "styles.css") },
      { find: /^@saint333\/ui$/, replacement: resolve(uiSrc, "index.ts") },
      { find: /^@saint333\/layouts$/, replacement: resolve(layoutsSrc, "index.ts") },
    ];
    // Storybook tipa `resolve.alias` como `any`; se acota a las dos formas que admite Vite.
    const existingAliases = config.resolve?.alias as Record<string, string> | Alias[] | undefined;
    const configuredAliases: Alias[] = Array.isArray(existingAliases)
      ? existingAliases
      : Object.entries(existingAliases ?? {}).map(([find, replacement]) => ({ find, replacement }));

    config.resolve = { ...config.resolve, alias: [...sourceAliases, ...configuredAliases] };

    return config;
  },
};

export default config;

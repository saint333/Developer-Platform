import base from "@developer-platform/config-eslint/base";

/** Lint de los archivos de tooling que viven en la raíz (Storybook). */
export default [
  ...base,
  {
    files: ["**/*.tsx"],
    rules: {
      "@typescript-eslint/no-confusing-void-expression": "off",
    },
  },
  {
    ignores: ["node_modules/**", "storybook-static/**", "packages/**", "apps/**", ".next/**"],
  },
];

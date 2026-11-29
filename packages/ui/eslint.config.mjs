import base from "@developer-platform/config-eslint/base";

export default [
  ...base,
  {
    files: ["**/*.tsx"],
    rules: {
      // El tipado de JSX ya garantiza props; la regla exige asserts redundantes en handlers.
      "@typescript-eslint/no-confusing-void-expression": "off",
    },
  },
  { ignores: ["storybook-static/**", ".storybook/**"] },
];

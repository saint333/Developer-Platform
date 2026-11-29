import base from "@developer-platform/config-eslint/base";

export default [
  ...base,
  {
    files: ["**/*.tsx"],
    rules: {
      "@typescript-eslint/no-confusing-void-expression": "off",
    },
  },
];

import base from "@saint333/config-eslint/base";

export default [
  ...base,
  {
    files: ["**/*.tsx"],
    rules: {
      "@typescript-eslint/no-confusing-void-expression": "off",
    },
  },
];

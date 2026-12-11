import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // `platform/` es la copia empaquetada para npm: sus pruebas se ejecutan en el monorepo, no aquí.
    exclude: ["platform/**", "dist/**", "node_modules/**"],
    // Los tests de lifecycle crean repositorios Git reales; bajo carga superan 5 s sin fallar.
    testTimeout: 20_000,
  },
});

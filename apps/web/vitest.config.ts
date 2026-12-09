import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    setupFiles: ["./test/setup.ts"],
    include: ["features/**/*.test.{ts,tsx}"],
    // Los paquetes publicados son ESM con imports relativos sin extensión: Vitest debe
    // transformarlos en lugar de externalizarlos a Node, que no resuelve esas rutas.
    server: { deps: { inline: ["@saint333/ui", "@saint333/layouts", "@saint333/api-client"] } },
  },
});

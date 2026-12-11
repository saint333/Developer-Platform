import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type { NextConfig } from "next";

/**
 * El proyecto tiene un único `.env` en la raíz y Next solo carga los de `apps/web`.
 * Se carga aquí para que `NEXT_PUBLIC_API_URL` llegue al bundle del cliente y del servidor.
 */
const projectEnv = resolve(process.cwd(), "../../.env");
if (existsSync(projectEnv)) {
  process.loadEnvFile(projectEnv);
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Runtime de producción sin el workspace completo (ADR de optimización de imágenes).
  output: "standalone",
  transpilePackages: ["@saint333/ui", "@saint333/layouts"],
  env: {
    NEXT_PUBLIC_API_URL: process.env["NEXT_PUBLIC_API_URL"] ?? "http://localhost:4000",
  },
};

export default nextConfig;

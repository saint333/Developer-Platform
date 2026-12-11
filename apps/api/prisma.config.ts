import { config } from "dotenv";
import { defineConfig } from "prisma/config";

config({ path: "../../.env" });

const shadowDatabaseUrl = process.env["SHADOW_DATABASE_URL"];

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: process.env["DATABASE_URL"] ?? "",
    // Solo la usa `migrate diff`: permite comprobar schema/migraciones sin tocar la base real.
    ...(shadowDatabaseUrl ? { shadowDatabaseUrl } : {}),
  },
});

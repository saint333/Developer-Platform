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
    // Las migraciones usan el rol propietario; la aplicación usa el rol de runtime (ADR 046).
    url: process.env["MIGRATE_DATABASE_URL"] ?? process.env["DATABASE_URL"] ?? "",
    // Solo la usa `migrate diff`: permite comprobar schema/migraciones sin tocar la base real.
    ...(shadowDatabaseUrl ? { shadowDatabaseUrl } : {}),
  },
});

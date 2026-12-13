import { config } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/infrastructure/prisma/generated/client";
import { loadEnv } from "../src/config/env";

config({ path: "../../.env" });

async function main(): Promise<void> {
  const env = loadEnv();
  const adapter = new PrismaPg({ connectionString: env.MIGRATE_DATABASE_URL ?? env.DATABASE_URL });
  const prisma = new PrismaClient({ adapter });
  try {
    const rows = await prisma.$queryRaw<{ ok: number }[]>`SELECT 1 AS ok`;
    if (rows[0]?.ok !== 1) {
      throw new Error("Respuesta inesperada de PostgreSQL");
    }
    console.log("Conexión con PostgreSQL verificada.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Fallo de conexión con PostgreSQL: ${message}`);
  process.exitCode = 1;
});

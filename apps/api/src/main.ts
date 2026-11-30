import "reflect-metadata";
import { resolve } from "node:path";
import { NestFactory } from "@nestjs/core";
import { config } from "dotenv";
import { AppModule } from "./app.module";
import { loadEnv } from "./config/env";

// Las variables inyectadas por el entorno tienen prioridad; el .env de la raíz solo rellena huecos.
config({ path: resolve(__dirname, "../../../.env"), quiet: true });

async function bootstrap(): Promise<void> {
  const env = loadEnv();
  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: env.API_CORS_ORIGIN, credentials: true });
  await app.listen(env.API_PORT);
}

bootstrap().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

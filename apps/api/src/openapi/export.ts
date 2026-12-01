import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, relative, resolve } from "node:path";

import { AppModule } from "../app.module";
import { createOpenApiDocument } from "./document";

/**
 * Exporta el contrato OpenAPI a `packages/api-client/openapi.json`.
 * No arranca el servidor ni ejecuta hooks de inicialización (no requiere base de datos).
 */
async function exportOpenApi(): Promise<void> {
  Logger.overrideLogger(false);
  const app = await NestFactory.create(AppModule);
  try {
    const document = createOpenApiDocument(app);
    const output = resolve(__dirname, "../../../../packages/api-client/openapi.json");
    await mkdir(dirname(output), { recursive: true });
    await writeFile(output, `${JSON.stringify(document, null, 2)}\n`, "utf8");
    console.log(`OpenAPI exportado en ${relative(process.cwd(), output)}`);
  } finally {
    await app.close();
  }
}

exportOpenApi().catch((error: unknown) => {
  console.error(error instanceof Error ? (error.stack ?? error.message) : error);
  process.exitCode = 1;
});

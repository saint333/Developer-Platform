import type { INestApplication } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from "@nestjs/swagger";

/** Documento OpenAPI único, compartido por Swagger y por el cliente generado. */
export function createOpenApiDocument(app: INestApplication): OpenAPIObject {
  return SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle("Developer Platform API")
      .setVersion("0.1.0")
      .addBearerAuth()
      .build(),
  );
}

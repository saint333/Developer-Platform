import { applyDecorators } from "@nestjs/common";
import { ApiQuery } from "@nestjs/swagger";

/** Documenta los parámetros de paginación comunes en el contrato OpenAPI. */
export function ApiPaginationQuery(): MethodDecorator {
  return applyDecorators(
    ApiQuery({ name: "page", required: false, schema: { type: "integer", minimum: 1, default: 1 } }),
    ApiQuery({ name: "pageSize", required: false, schema: { type: "integer", minimum: 1, maximum: 100, default: 20 } }),
  );
}

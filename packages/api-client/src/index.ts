import createClient, { type ClientOptions } from "openapi-fetch";

import type { components, paths } from "./schema";

export type { components, operations, paths } from "./schema";

/** Esquemas DTO generados desde el contrato OpenAPI. */
export type ApiSchema = components["schemas"];

export type ApiClient = ReturnType<typeof createClient<paths>>;

/**
 * Crea un cliente tipado. La URL base, cabeceras y `fetch` se inyectan desde la
 * aplicación para que el paquete no dependa de variables de entorno ni de Next.js.
 */
export function createApiClient(options: ClientOptions = {}): ApiClient {
  return createClient<paths>(options);
}

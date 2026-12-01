# @developer-platform/api-client

Cliente HTTP tipado generado desde el contrato OpenAPI de `apps/api`. No importa Prisma ni
tipos internos del backend: solo los DTO publicados en `openapi.json`.

## Uso

```ts
import { createApiClient } from "@developer-platform/api-client";

const api = createApiClient({
  baseUrl: process.env.NEXT_PUBLIC_API_URL,
  headers: { Authorization: `Bearer ${accessToken}` },
});

const { data, error, response } = await api.GET("/categories", {
  params: { query: { page: 1, pageSize: 20 } },
});
```

`createApiClient` no conoce variables de entorno ni cookies: la aplicación inyecta `baseUrl`,
cabeceras y, si hace falta, `credentials`. Las operaciones devuelven `{ data, error, response }`
sin lanzar excepciones.

## Regeneración

El contrato se genera desde el backend y el cliente desde ese contrato:

```bash
pnpm run openapi:export
pnpm run openapi:generate
```

`pnpm run openapi:check` comprueba en CI que ambos artefactos están sincronizados. No editar
`openapi.json` ni `src/schema.d.ts` a mano.

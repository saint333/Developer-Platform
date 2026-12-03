# Clientes (FASE 4, reapertura ADR 019)

Módulo de clientes de venta. Decisiones en [ADR 021](../decisions/021-customers.md); el orden de
la reapertura está en [ADR 019](../decisions/019-phase-4-reopened-modules.md).

## Modelo de datos

- `Customer`: `id`, `code` único (se normaliza a mayúsculas), `name`, `taxId?`, `email?`,
  `phone?`, `address?`, `isActive`, timestamps.
- Índices por `name`, `isActive` y `taxId`. `taxId` no es único.

## Endpoints

| Método | Ruta | Permiso |
|---|---|---|
| `GET` | `/customers?page=&pageSize=&search=&isActive=` | `customers.read` |
| `POST` | `/customers` | `customers.create` |
| `GET` | `/customers/:id` | `customers.read` |
| `PATCH` | `/customers/:id` | `customers.update` |
| `PATCH` | `/customers/:id/status` | `customers.update` |

`search` busca en nombre, código y documento fiscal. Los listados devuelven
`{ items, total, page, pageSize }`.

## Validación y reglas

- DTOs de entrada con Zod y errores con la estructura única de la API.
- `code` obligatorio, normalizado a mayúsculas y único; duplicado devuelve 409.
- `email` debe tener formato válido. `taxId`, `phone` y `address` son opcionales y se pueden
  vaciar enviando `null`.
- Sin borrado físico: el estado se cambia con `/status` y se conserva la auditoría.
- Cada alta, edición y cambio de estado se registra en auditoría (`customer.*`).

## Frontend

Ruta `/customers` en `apps/web`, bajo el layout comercial. Incluye alta y edición, búsqueda por
nombre, código o documento, cambio de estado y paginación. Formulario con React Hook Form + Zod;
los campos opcionales vacíos se envían como `null`.

## Fuera de alcance

- Ventas y facturación, que consumirán este módulo cuando se implementen.

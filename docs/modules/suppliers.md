# Proveedores (FASE 4, reapertura ADR 019)

Maestro de proveedores de compra. Decisiones en [ADR 022](../decisions/022-suppliers.md); el
orden de la reapertura está en [ADR 019](../decisions/019-phase-4-reopened-modules.md).

## Modelo de datos

- `Supplier`: `id`, `code` único (se normaliza a mayúsculas), `name`, `taxId?`, `contactName?`,
  `email?`, `phone?`, `address?`, `isActive`, timestamps.
- Índices por `name`, `isActive` y `taxId`. `taxId` no es único.

## Endpoints

| Método | Ruta | Permiso |
|---|---|---|
| `GET` | `/suppliers?page=&pageSize=&search=&isActive=` | `suppliers.read` |
| `POST` | `/suppliers` | `suppliers.create` |
| `GET` | `/suppliers/:id` | `suppliers.read` |
| `PATCH` | `/suppliers/:id` | `suppliers.update` |
| `PATCH` | `/suppliers/:id/status` | `suppliers.update` |

`search` busca en nombre, código y documento fiscal. Los listados devuelven
`{ items, total, page, pageSize }`.

## Validación y reglas

- DTOs de entrada con Zod y errores con la estructura única de la API.
- `code` obligatorio, normalizado a mayúsculas y único; duplicado devuelve 409.
- `email` debe tener formato válido. `taxId`, `contactName`, `phone` y `address` son opcionales y
  se pueden vaciar enviando `null`.
- Sin borrado físico: el estado se cambia con `/status` y se conserva la auditoría.
- Cada alta, edición y cambio de estado se registra en auditoría (`supplier.*`).

## Frontend

Ruta `/suppliers` en `apps/web`, bajo el layout comercial. Incluye alta y edición, búsqueda por
nombre, código o documento fiscal, filtro por estado y cambio de estado. El formulario usa
React Hook Form y Zod; los campos opcionales vacíos se envían como `null`. Pruebas en
`features/suppliers/supplier-form.test.tsx`.

## Fuera de alcance

- Compras, que consumen este módulo en el siguiente incremento (`docs/modules/purchases.md`).

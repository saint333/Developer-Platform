# Compras (FASE 4, reapertura ADR 019)

Compras a proveedor con recepción en inventario. Decisiones en
[ADR 023](../decisions/023-purchases.md); inventario en [inventory](inventory.md); el orden de la
reapertura está en [ADR 019](../decisions/019-phase-4-reopened-modules.md).

## Modelo de datos

- `Purchase`: `id`, `number` único, `supplierId`, `warehouseId`, `status` (`DRAFT`, `RECEIVED`,
  `CANCELLED`), `notes?`, `receivedAt?`, `createdById?`, timestamps.
- `PurchaseLine`: `id`, `purchaseId`, `productId`, `quantity` (entero positivo), `unitCost`
  (`Decimal(12,2)`). Único por compra y producto.
- El total se calcula en la respuesta (`Σ quantity × unitCost`), no se almacena.

## Endpoints

| Método | Ruta | Permiso |
|---|---|---|
| `GET` | `/purchases?page=&pageSize=&status=&supplierId=` | `purchases.read` |
| `POST` | `/purchases` | `purchases.create` |
| `GET` | `/purchases/:id` | `purchases.read` |
| `PATCH` | `/purchases/:id` | `purchases.update` |
| `POST` | `/purchases/:id/receive` | `purchases.receive` |
| `POST` | `/purchases/:id/cancel` | `purchases.update` |

## Flujo

1. Se crea en `DRAFT` con líneas; se valida que proveedor, almacén y productos existan.
2. `PATCH` solo funciona en borrador y reemplaza todas las líneas si se envían.
3. `receive` genera una entrada de inventario por línea en una única transacción, con clave de
   idempotencia `purchase:<id>:<lineId>`, marca la compra como `RECEIVED` y guarda `receivedAt`.
   Repetir la llamada no duplica movimientos.
4. `cancel` solo desde `DRAFT`. Una compra recibida se corrige con un ajuste de inventario.

## Validación y reglas

- `number` obligatorio, normalizado a mayúsculas y único; duplicado devuelve 409.
- Al menos una línea; cada producto aparece una sola vez; cantidad entera mayor que cero;
  coste unitario no negativo.
- Estados inválidos (editar o cancelar una compra recibida, recibir una cancelada) devuelven 409.
- Auditoría `purchase.created/updated/received/cancelled`; el lote de inventario se audita como
  `inventory.movements_batch_created`.

## Frontend

Ruta `/purchases` en `apps/web`, bajo el layout comercial. Permite crear borradores con varias
líneas, editar solo borradores, recibir (suma stock) y cancelar; hay filtro por estado. Los
selectores de proveedor, almacén y producto usan los listados existentes. Las cantidades y costes
se envían como números. Pruebas en `features/purchases/purchase-form.test.tsx`.

## Fuera de alcance

- Recepción parcial, devoluciones a proveedor y facturas de compra.

# Ventas (FASE 4, reapertura ADR 019)

Ventas a cliente con confirmación que descuenta inventario. Decisiones en
[ADR 024](../decisions/024-sales.md); compras en [purchases](purchases.md); inventario en
[inventory](inventory.md).

## Modelo de datos

- `Sale`: `id`, `number` único, `customerId?` (opcional), `warehouseId`, `status` (`DRAFT`,
  `CONFIRMED`, `CANCELLED`), `notes?`, `confirmedAt?`, `createdById?`, timestamps.
- `SaleLine`: `id`, `saleId`, `productId`, `quantity` (entero positivo), `unitPrice`
  (`Decimal(12,2)`). Único por venta y producto.
- El total se calcula en la respuesta (`Σ quantity × unitPrice`), no se almacena.

## Endpoints

| Método | Ruta | Permiso |
|---|---|---|
| `GET` | `/sales?page=&pageSize=&status=&customerId=` | `sales.read` |
| `POST` | `/sales` | `sales.create` |
| `GET` | `/sales/:id` | `sales.read` |
| `PATCH` | `/sales/:id` | `sales.update` |
| `POST` | `/sales/:id/confirm` | `sales.confirm` |
| `POST` | `/sales/:id/cancel` | `sales.update` |

## Flujo

1. Se crea en `DRAFT` con líneas; el cliente es opcional. Se valida que cliente, almacén y
   productos existan.
2. `PATCH` solo funciona en borrador y reemplaza todas las líneas si se envían.
3. `confirm` genera una salida de inventario por línea en una única transacción con clave
   `sale:<id>:<lineId>`, marca `CONFIRMED` y guarda `confirmedAt`. Si falta saldo, responde 409 y
   la venta sigue en borrador. Repetir la confirmación no duplica movimientos.
4. `cancel` solo desde `DRAFT`. Una venta confirmada se corrige con un ajuste de inventario.

## Validación y reglas

- `number` obligatorio, normalizado a mayúsculas y único; duplicado devuelve 409.
- Al menos una línea; cada producto aparece una sola vez; cantidad entera mayor que cero; precio
  unitario no negativo.
- Editar o cancelar una venta confirmada, o confirmar una cancelada, devuelve 409.
- Auditoría `sale.created/updated/confirmed/cancelled`; el lote de inventario se audita como
  `inventory.movements_batch_created`.

## Frontend

Ruta `/sales` en `apps/web`, bajo el layout comercial. Permite crear borradores con varias
líneas (cliente opcional, con "Venta de mostrador" por defecto), editar solo borradores, confirmar
(descuenta stock) y cancelar; hay filtro por estado. El precio de cada línea lo introduce el
usuario y se envía como número, sin copiarlo del producto (ADR 024). Pruebas en
`features/sales/sale-form.test.tsx`.

## Fuera de alcance

- Devoluciones, reservas de stock, descuentos e impuestos por línea.

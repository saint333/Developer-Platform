# ADR 023: Módulo de Compras

- **Estado:** Aceptada
- **Fecha:** 2026-12-02
- **Fase:** FASE 4 (reapertura parcial, ADR 019)
- **Relacionado:** ADR 014 (inventario por movimientos), ADR 019, ADR 022 (proveedores)

## Contexto

Con productos, almacenes, inventario y proveedores listos, Compras es el primer módulo que une
catálogo con inventario. El riesgo principal es recibir la misma compra dos veces y duplicar
stock, o dejar una recepción a medias. El ADR 019 lo fija como cuarto incremento, antes de
Ventas.

## Decisión

1. **Modelo `Purchase` + `PurchaseLine`.**
   - `Purchase`: `number` único (lo aporta el cliente, normalizado a mayúsculas), `supplierId`,
     `warehouseId`, `status` (`DRAFT`, `RECEIVED`, `CANCELLED`), `notes?`, `receivedAt?`,
     `createdById?` y timestamps.
   - `PurchaseLine`: `productId`, `quantity` entero positivo y `unitCost` `Decimal(12,2)`, único
     por `(purchaseId, productId)`.
   - Claves foráneas `Restrict` a proveedor, almacén y producto; en cascada solo de compra a
     líneas.
2. **Flujo de estados:** `DRAFT` → `RECEIVED` (recepción) o `CANCELLED`. Una compra recibida no
   se edita ni se cancela; la corrección se hace con un movimiento de ajuste en inventario.
   Cancelar exige que la compra siga en borrador.
3. **Recepción atómica e idempotente.** `POST /purchases/:id/receive` genera una entrada (`IN`)
   por línea dentro de **una sola transacción** en `InventoryService`, con clave de idempotencia
   `purchase:<purchaseId>:<lineId>`. Se añade `createMovementBatch` como método público de
   inventario; Compras no escribe tablas de otro módulo. Si la transacción de movimientos
   confirma y falla la actualización de estado, un reintento reproduce los movimientos
   existentes sin duplicarlos y completa el estado.
4. **Totales derivados.** El total de la compra se calcula sumando `quantity × unitCost`; no se
   persiste una columna que pueda quedar desincronizada.
5. **Permisos** `purchases.read`, `purchases.create`, `purchases.update` (editar y cancelar) y
   `purchases.receive`.
6. **API REST** en `/purchases`: listado paginado con filtro por estado y proveedor, consulta,
   alta en borrador, edición parcial (reemplaza líneas), recepción y cancelación.

## Alternativas descartadas

- **Recibir línea a línea con `POST /inventory/movements`:** una recepción podría quedar a
  medias si falla una línea, y el estado de la compra no sería fiable.
- **Compra que modifica stock al crearse:** impide corregir errores antes de recibir y mezcla
  documento con movimiento.
- **Numeración automática:** exige una secuencia por organización que aún no existe; el número
  lo aporta el cliente y la unicidad la garantiza la base de datos.

## Consecuencias

- Ventas podrá reutilizar el patrón: documento en borrador, confirmación atómica e idempotente.
- Un ajuste posterior corrige recepciones erróneas; no se implementa todavía la recepción
  parcial ni la devolución a proveedor.
- Entrega backend y contrato; UI en `apps/web` pendiente.
- Migración `20261202234619_add_purchases` con tablas, índices, unicidad y claves foráneas.

# ADR 024: Módulo de Ventas

- **Estado:** Aceptada
- **Fecha:** 2026-12-02
- **Fase:** FASE 4 (reapertura parcial, ADR 019)
- **Relacionado:** ADR 014 (inventario), ADR 019, ADR 021 (clientes), ADR 023 (compras)

## Contexto

Ventas es el quinto incremento de ADR 019 y el primer módulo que descuenta stock. A diferencia
de una compra, una venta puede fallar por falta de existencias, así que la operación debe ser
atómica: no puede quedar una venta confirmada con parte de sus líneas aplicadas ni stock
negativo. La confirmación también tiene que tolerar reintentos.

## Decisión

1. **Modelo `Sale` + `SaleLine`.**
   - `Sale`: `number` único (normalizado a mayúsculas), `customerId?` (opcional para ventas de
     mostrador), `warehouseId`, `status` (`DRAFT`, `CONFIRMED`, `CANCELLED`), `notes?`,
     `confirmedAt?`, `createdById?` y timestamps.
   - `SaleLine`: `productId`, `quantity` entero positivo, `unitPrice` `Decimal(12,2)`, único por
     `(saleId, productId)`.
   - Claves foráneas `Restrict` a cliente, almacén y producto; cascada solo de venta a líneas.
2. **Flujo de estados:** `DRAFT` → `CONFIRMED` (confirmación) o `CANCELLED`. Solo se edita y
   cancela en borrador. Una venta confirmada se corrige con un ajuste de inventario; no se
   implementa todavía la devolución de cliente.
3. **Confirmación atómica e idempotente.** `POST /sales/:id/confirm` genera una salida (`OUT`) por
   línea con `InventoryService.createMovementBatch`, clave `sale:<saleId>:<lineId>` y motivo
   `Venta <number>`. Si alguna línea deja el saldo negativo, la transacción completa revierte y la
   venta permanece en borrador. Repetir la confirmación no duplica movimientos.
4. **Precio unitario explícito.** El precio de la línea lo envía el cliente (la UI lo precarga con
   el precio del producto); no se copia automáticamente para que catálogo y documento no queden
   ligados. El total se deriva de las líneas y no se persiste.
5. **Permisos** `sales.read`, `sales.create`, `sales.update` (editar y cancelar) y `sales.confirm`.
6. **API REST** en `/sales`: listado paginado con filtro por estado y cliente, consulta, alta en
   borrador, edición parcial (reemplaza líneas), confirmación y cancelación.

## Alternativas descartadas

- **Descontar stock al crear la venta:** una venta en borrador no debe reservar ni mover
  existencias.
- **Confirmar línea a línea:** dejaría ventas a medias y stock descontado sin documento completo.
- **Precio tomado del producto en backend:** impide descuentos y complica las pruebas; el precio
  contractual se guarda en la línea.

## Consecuencias

- Reportes podrá sumar ventas confirmadas por rango de fechas y producto.
- La UI de ventas en `apps/web` queda pendiente; el contrato ya está disponible.
- Migración `20261202235336_add_sales` con tablas, índices, unicidad y claves foráneas.

# ADR 014: Almacenes, inventario y movimientos (FASE 4)

- **Estado:** Aceptado
- **Fecha:** 2026-12-01

## Contexto

ADR 012 dejó el stock fuera del catálogo: el saldo debe derivarse de movimientos. Esta porción
añade almacenes y movimientos de inventario, que son operaciones críticas (AGENTS §9).

## Decisión

1. **`Warehouse`**: almacén con `code` único, `name`, `isActive`. Sin borrado físico; se activa o
   desactiva con `/status`, igual que categorías y productos.
2. **`InventoryMovement`**: registro inmutable. Campos: `productId`, `warehouseId`, `type`
   (`IN`, `OUT`, `ADJUSTMENT`), `quantity` (entero positivo), `reason` opcional, `actorId`,
   `idempotencyKey` único y `createdAt`. No se edita ni se borra.
   - `IN` suma, `OUT` resta, `ADJUSTMENT` suma un delta con signo (no puede ser cero).
3. **Saldo derivado**: no hay columna de stock. El saldo de un producto en un almacén es la suma
   firmada de sus movimientos.
4. **Concurrencia**: un movimiento que reduce el saldo se ejecuta en una transacción Prisma
   Serializable que lee el saldo y comprueba que no quede negativo antes de insertar. Así dos
   salidas simultáneas no pueden dejar el saldo por debajo de cero.
5. **Idempotencia**: `idempotencyKey` es obligatoria en la creación de movimientos y tiene
   restricción única. Un reintento con la misma clave devuelve el movimiento original en lugar
   de duplicarlo.
6. **Permisos**: `warehouses.read`, `warehouses.create`, `warehouses.update`, `inventory.read`,
   `inventory.create_movement`, declarados en el seed.
7. Auditoría en cada creación de almacén y de movimiento.
8. El módulo de inventario valida el producto y el almacén con sus servicios públicos
   (`ensureExists`), sin consultar sus tablas.

## Alternativas consideradas

- **Columna de stock en `Product`:** descartada por ADR 012 y AGENTS §9: no permite auditar ni
  reconstruir el saldo.
- **Bloqueo optimista con versión en el producto:** descartado por ahora; la transacción
  Serializable basta para esta porción sin una columna adicional.
- **Movimientos editables con anulación:** descartado; la corrección se hace con un movimiento
  de `ADJUSTMENT` que deja rastro.

## Consecuencias

- Consultar el saldo agrega movimientos; es aceptable para el volumen inicial. Si crece, se
  añadirá una proyección de saldo mediante un ADR nuevo.
- Las transacciones Serializable pueden devolver error de conflicto; la API lo traduce a un
  error de reintento, no a un 500.
- Variantes, compras y ventas consumirán este módulo; quedan fuera de esta porción.

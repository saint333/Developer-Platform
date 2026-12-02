# Almacenes e inventario (FASE 4)

Segunda porción de la FASE 4. Alcance: almacenes, movimientos de inventario y saldos. Las
decisiones estructurales están en [ADR 014](../decisions/014-phase-4-inventory.md) y el alcance
cerrado de la fase en [ADR 015](../decisions/015-phase-4-scope.md).

## Modelo de datos

- `Warehouse`: `id`, `code` único (mayúsculas), `name`, `address?`, `isActive`, timestamps.
- `InventoryMovement`: `id`, `productId`, `warehouseId`, `type` (`IN`, `OUT`, `ADJUSTMENT`),
  `quantity`, `reason?`, `idempotencyKey` única, `createdById`, `createdAt`.
- **No existe una columna de stock.** El saldo es la suma firmada de los movimientos de un
  producto en un almacén (AGENTS §9).
- Los movimientos son inmutables: no hay endpoint de edición ni de borrado.

## Endpoints

### Almacenes

| Método | Ruta | Permiso |
|---|---|---|
| `GET` | `/warehouses?page=&pageSize=&search=&isActive=` | `warehouses.read` |
| `POST` | `/warehouses` | `warehouses.create` |
| `GET` | `/warehouses/:id` | `warehouses.read` |
| `PATCH` | `/warehouses/:id` | `warehouses.update` |
| `PATCH` | `/warehouses/:id/status` | `warehouses.update` |

### Inventario

| Método | Ruta | Permiso |
|---|---|---|
| `GET` | `/inventory/movements?page=&pageSize=&productId=&warehouseId=&type=` | `inventory.read` |
| `POST` | `/inventory/movements` | `inventory.create_movement` |
| `GET` | `/inventory/stock?productId=&warehouseId=` | `inventory.read` |

## Reglas

- `IN` y `OUT` guardan una cantidad positiva; `ADJUSTMENT` guarda el delta con signo.
- Una salida que dejaría el saldo negativo se rechaza con `409 Conflict`. La comprobación y la
  inserción ocurren en una transacción Prisma Serializable, de modo que dos salidas simultáneas no
  pueden dejar el saldo por debajo de cero.
- `idempotencyKey` es obligatoria y única: un reintento con la misma clave devuelve el movimiento
  original en lugar de duplicarlo.
- `createMovementBatch` registra varios movimientos en una sola transacción. Lo usan la
  recepción de compras (ADR 023, entradas) y la confirmación de ventas (ADR 024, salidas, con
  rechazo de saldo negativo) para que se apliquen todas las líneas o ninguna.
- El módulo valida producto y almacén mediante los servicios públicos `ProductsService` y
  `WarehousesService`, sin leer sus tablas.
- Cada alta de almacén y cada movimiento se registra en auditoría.
- El `code` del almacén se normaliza a mayúsculas y es único.

## Frontend

- `/inventory/warehouses`: alta y edición, búsqueda, estado y paginación
  (`apps/web/features/inventory/warehouse-manager.tsx`).
- `/inventory/movements`: registro de entradas, salidas y ajustes con clave de idempotencia
  generada por envío (`apps/web/features/inventory/movement-form.tsx`).
- Ambas rutas comparten `InventoryShell`, con el mismo patrón que `catalog/`.

## Pruebas

- `inventory.service.spec.ts`: 6 pruebas unitarias de saldo, signos, idempotencia y permisos de
  entrada de datos.
- `inventory.integration.spec.ts`: 2 pruebas contra PostgreSQL real en una base aislada
  (`TEST_DATABASE_URL`). Comprueban el rechazo de saldo negativo y que un reintento con la misma
  clave devuelve el mismo movimiento. Sin la variable, la suite se omite.
- `movement-form.test.tsx`: 2 pruebas Vitest del formulario.

## Fuera de alcance

Transferencias entre almacenes, reservas y coste medio ponderado. Reportes sigue pendiente
(ADR 019).

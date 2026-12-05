# Fase 1: estabilización y corrección de problemas críticos

Rama: `feature/phase-1-stabilization`. Base de referencia: diagnóstico de Fase 0 (`docs/audits/2026-12-diagnostico-fase-0.md`). Cambios sin commitear.

## 1. Problemas encontrados

Según el diagnóstico de Fase 0 y la revisión de código de esta fase:

- **Rotación de refresh tokens**: riesgo de doble consumo concurrente del mismo token.
- **Inventario**: aislamiento `Serializable` sin tratamiento de conflictos (P2034 / errores de serialización del adaptador). Sin reintentos ni clasificación.
- **Ajustes negativos concurrentes**: con `@prisma/adapter-pg` el conflicto llega como `DriverAdapterError` (`TransactionWriteConflict`), no como P2034; no se reconocía.
- **Compras y ventas**: la verificación de estado y la creación de movimientos no estaban en una única transacción con condición de estado; riesgo de doble confirmación/recepción y de cancelación concurrente incompatible.
- **Auditoría**: los registros de confirmación, recepción, cancelación y movimientos de inventario se escribían fuera de la transacción de la operación; una operación podía quedar sin registro.
- **Archivos**: la validación de tipo confiaba en el MIME declarado; no comprobaba la coherencia entre la extensión del nombre y el tipo, y `text/plain` con UTF-8 inválido dependía de un comprobación errónea (`TextDecoder` lanza, no devuelve `undefined`).
- **Integración en CI/local**: las 8 suites de integración usaban `describe.skip` sin `TEST_DATABASE_URL`; `pnpm test` podía quedar en verde sin ejecutar integración.

## 2. Problemas corregidos

- Concurrencia de inventario: reintentos limitados (3 intentos) ante conflictos de serialización; error 409 controlado al agotarlos; no se reintenta con cliente externo.
- Clasificación de errores: `isSerializationFailure` reconoce P2034 y `DriverAdapterError` con `TransactionWriteConflict`.
- Compras y ventas: confirmación/recepción y cancelación en `runSerializable` con `updateMany` condicionado a `status: DRAFT`; si `count === 0`, se relee dentro de la transacción (ya en el estado objetivo → idempotente; otro estado → 409).
- Auditoría: confirmación, recepción, cancelación de compras/ventas y creación de movimientos de inventario se registran dentro de la misma transacción.
- Archivos: extensión coherente con el MIME declarado; UTF-8 inválido rechazado correctamente.
- Separación de tests: `pnpm test` ejecuta solo unitarias; `pnpm run test:integration` ejecuta solo `*.integration.spec.ts` y falla explícitamente sin `TEST_DATABASE_URL`.

## 3. Archivos modificados

Creados:
- `apps/api/src/infrastructure/prisma/serializable-transaction.ts` (helper `runSerializable`, `isSerializationFailure`, `SERIALIZABLE_MAX_ATTEMPTS = 3`).
- `apps/api/src/infrastructure/prisma/serializable-transaction.spec.ts` (unitarias del helper).
- `apps/api/src/modules/auth/application/session.service.integration.spec.ts` (rotación).
- `apps/api/src/modules/inventory/inventory.integration.spec.ts` (inventario).
- `apps/api/jest.integration.config.js` (configuración de integración).

Modificados:
- `apps/api/src/modules/inventory/inventory.service.ts` (`runSerializable`, auditoría en `tx`, lote con `tx` externo).
- `apps/api/src/modules/audit/audit.service.ts` (`record(entry, tx?)`).
- `apps/api/src/modules/sales/sales.service.ts` y `sales.service.spec.ts`, `sales.integration.spec.ts`.
- `apps/api/src/modules/purchases/purchases.service.ts` y `purchases.service.spec.ts`, `purchases.integration.spec.ts`.
- `apps/api/src/modules/inventory/inventory.service.spec.ts` (expectativa de auditoría en `tx`).
- `apps/api/src/modules/files/files.service.ts` y `files.service.spec.ts`.
- `apps/api/jest.config.js` (excluye integración).
- `apps/api/package.json` (`test`, `test:integration`).
- `.github/workflows/ci.yml` (comentario y verificación de la URL de integración).
- `docs/development/commands.md`.

No se tocó el CLI, ni multiempresa, ni dependencias, ni migraciones.

## 4. Decisiones técnicas

- **Rotación de refresh tokens**: el código ya usaba `updateMany` condicional; no se cambió, solo se añadieron pruebas que demuestran una única rotación exitosa.
- **Reintentos**: solo en transacciones propias del servicio; con cliente externo no se reintenta porque la transacción no pertenece al servicio (el llamador decide).
- **Errores de serialización con `@prisma/adapter-pg`**: se reconocen tanto P2034 como `DriverAdapterError` con `TransactionWriteConflict`.
- **Estado condicional**: `updateMany` con `where: { id, status: "DRAFT" }` dentro de la transacción; relectura si no afecta filas, para distinguir idempotencia (mismo estado objetivo) de conflicto (otro estado).
- **Auditoría transaccional**: `AuditService.record(entry, tx?)` escribe en la transacción si recibe `tx`. Excepción documentada: los registros de creación/edición de maestros (productos, clientes, etc.) siguen fuera de transacción dedicada; no son operaciones críticas de esta fase y no se cambió su comportamiento.
- **Archivos**: la lista de extensiones y MIME es explícita; la firma (magic bytes) se valida para PNG, JPEG y PDF; `text/plain` se valida como UTF-8 sin bytes nulos.
- **Tests**: separación por nombre de archivo (`*.integration.spec.ts`) y dos configuraciones de Jest, sin variables de entorno de modo en los scripts (la expansión de variables en Windows no es portable).

## 5. Cambios en transacciones

| Operación | Antes | Ahora |
|---|---|---|
| Confirmar venta | verificación y movimientos en transacciones separadas | Una transacción `Serializable`: `updateMany` condicionado, movimientos, cambio de estado, auditoría |
| Cancelar venta | sin condición de estado atómica | Una transacción con `updateMany` condicionado a `DRAFT` y auditoría |
| Recibir compra | separado | Una transacción: movimientos (vía `createMovementBatch` con `tx`), estado y auditoría |
| Cancelar compra | sin condición atómica | Una transacción con `updateMany` condicionado a `DRAFT` y auditoría |
| Movimiento de inventario | movimiento y auditoría separados | Movimiento y auditoría en la misma transacción |
| Lote de inventario con `tx` externo | sin auditoría transaccional | Movimientos y auditoría dentro de `tx`, sin transacción anidada |

## 6. Estrategia de concurrencia

- Aislamiento `Serializable` en operaciones de inventario, confirmación/recepción y cancelación.
- Reintentos limitados a `SERIALIZABLE_MAX_ATTEMPTS = 3`; al agotarse, error controlado 409 (`ConflictException`). Sin reintentos infinitos.
- Condición de estado en SQL (`updateMany` con `status: DRAFT`) como barrera adicional: dos operaciones sobre el mismo documento no pueden ambas pasar de `DRAFT`.
- Refresh tokens: actualización condicional; solo una rotación afecta la fila.

## 7. Pruebas agregadas

Integración (PostgreSQL dedicada). Las suites nuevas o modificadas de esta fase suman 22 pruebas; las 29 de `test:integration` (8 suites) incluyen 7 pruebas de integración preexistentes de otros módulos:
- Sesiones (5): dos rotaciones simultáneas con el mismo token (exactamente una), tras la carrera solo un token nuevo y el original revocado, reutilización de token consumido revoca la familia, rotación normal, token expirado o revocado no rota.
- Inventario (7): salida sin saldo, ajuste negativo sin saldo, dos salidas simultáneas que superan el saldo, ajuste positivo, dos ajustes negativos simultáneos, saldo igual a la suma firmada de movimientos, reintento con la misma clave devuelve el mismo movimiento.
- Ventas (5): confirmación normal, confirmación sin saldo deja borrador, dos confirmaciones simultáneas, confirmación vs cancelación simultáneas, fallo tras crear movimientos con rollback completo.
- Compras (5): creación y recepción una sola vez, no editar ni cancelar una compra recibida, dos recepciones simultáneas, recepción vs cancelación simultáneas, fallo tras crear movimientos con rollback completo.

Unitarias:
- `serializable-transaction.spec.ts` (7): éxito sin reintento, reintento P2034 y `DriverAdapterError`, máximo de intentos, error no de serialización sin reintento.
- Archivos: extensión incoherente, ejecutable con nombre válido, archivo vacío, UTF-8 inválido, además de las existentes.
- Ventas, compras e inventario: expectativas actualizadas a transacción y auditoría con `tx`.

## 8. Resultados reales de ejecución

Ejecutado en `apps/api` (Windows, pnpm, PostgreSQL 17 en contenedor dedicado `devplatform-test-pg`, puerto 5434, base `developer_platform_test`):

| Comando | Resultado |
|---|---|
| `pnpm run typecheck` | OK (exit 0) |
| `pnpm run lint` | OK (exit 0), tras corregir 9 errores de lint introducidos por los cambios |
| `pnpm run test` (unitarias) | OK: 19 suites, 117 pruebas |
| `pnpm run test:integration` | OK: 8 suites, 29 pruebas |
| `pnpm run test:integration` sin `TEST_DATABASE_URL` | Falla explícita (exit 1) con mensaje claro |
| `pnpm run build` | OK (`nest build`, exit 0) |
| `npx prisma validate` | OK (schema válido) |
| E2E (`pnpm run test:e2e`) | **No ejecutado.** Requiere API y web levantadas, base de datos y `E2E_ADMIN_PASSWORD`; no se configuró en este entorno. |

Comparación con Fase 0: el diagnóstico tenía 13 pruebas de integración omitidas silenciosamente y 115 pruebas Jest totales. Ahora la integración se ejecuta y falla si no hay base; hay 29 pruebas de integración reales y 117 unitarias.

Pruebas que fallaron durante el proceso (corregidas, no suprimidas):
- Mocks unitarios de ventas y compras (4), por el nuevo flujo `updateMany`/`findUniqueOrThrow`.
- Dos ajustes negativos concurrentes: `DriverAdapterError` no reconocido como conflicto (corregido en `isSerializationFailure`).
- Lint: `async` sin `await`, comprobación de `TextDecoder` engañosa, asignaciones `any` en expectativas.
- Un fallo de integración de sesiones fue por expansión de variables en mi comando, no por el código.

## 9. Problemas pendientes

- **E2E** no ejecutado (ver sección 8).
- **Medición de 20.000 ventas y compras**: el diagnóstico (`sales.summary` 134–339 ms; compras 202–280 ms) no indica el script usado. No se reprodujo en esta fase; queda como no verificada. Para reproducirla hay que generar el dataset en la base de test dedicada y medir con un script versionado.
- **Agregaciones en memoria** de `sales.summary` y `purchases.summary` (cargan todas las líneas del periodo): sin cambio en esta fase; el volumen actual no lo justifica según el diagnóstico.
- **Auditoría de maestros** fuera de transacción dedicada (excepción documentada en la sección 4).
- **Multiempresa**: fuera de alcance, como se pidió.

## 10. Riesgos que todavía requieren atención

- Sin E2E en esta fase, la UI no tiene verificación de regresión tras los cambios de transacciones.
- El reintento de `Serializable` puede devolver 409 bajo alta contención; el cliente debe reintentar. No hay backoff.
- La detección de tipos de archivo cubre PNG, JPEG, PDF y texto. Otros formatos no se aceptan; no hay análisis antivirus.
- La validación de extensión depende del nombre original, que el cliente controla; la firma del contenido es la barrera principal.
- La protección de rotación de refresh tokens depende de la base de datos; un cambio de aislamiento en producción podría reabrir la carrera.

## Validación final independiente

Revisión realizada tras la fase, sobre la rama `feature/phase-1-stabilization`, sin commits ni push.

### Archivos revisados
- `apps/api/src/modules/auth/application/session.service.ts` (rotación de refresh tokens).
- `apps/api/src/modules/sales/sales.service.ts` y `purchases.service.ts` (confirmación/cancelación y recepción/cancelación).
- `apps/api/src/modules/files/files.service.ts` (validación de MIME, extensión, tamaño y firma).
- `apps/api/src/infrastructure/prisma/serializable-transaction.ts` (reintentos, P2034, DriverAdapterError).
- `apps/api/jest.config.js`, `apps/api/jest.integration.config.js`, `apps/api/prisma/seed.ts`, `e2e/auth.spec.ts`, `playwright.config.ts`.

### Problemas encontrados y correcciones
- No se requirieron cambios de código en esta revisión.
- Entorno: el E2E devolvía 401 porque la base de pruebas tenía un admin sembrado con otra contraseña. Se vació `developer_platform_test` (solo esa base) y se resembró con la contraseña de `.env`.
- Entorno: tras varios intentos de login, el limitador (`ThrottlerException`, 429, ventana de 15 min) bloqueó el E2E. Se reinició la API para reiniciar el contador en memoria.
- `apps/web/next-env.d.ts` cambió automáticamente por el servidor de desarrollo de Next.js (rutas `.next/dev`). No se ha commiteado.

### Resultados reales
- Integración (`pnpm run test:integration`, base `developer_platform_test`, puerto 5434): **8 suites, 29 pruebas, EXIT=0**.
- Unitarias (`pnpm run test` en `apps/api`): **19 suites, 117 pruebas, EXIT=0**.
- Build API (`nest build`): EXIT=0.
- E2E (`pnpm run test:e2e`): **2 passed, EXIT=0** (navegación protegida con cierre de sesión y credenciales inválidas).

### Verificaciones de requisitos
- Refresh token no consumible dos veces: pruebas de rotación concurrente y reutilización (revoca la familia y rechaza).
- Sin movimientos duplicados: pruebas de recepción y confirmación simultáneas.
- Sin inventario negativo: pruebas de salidas y ajustes concurrentes; el saldo nunca es negativo.
- Sin confirmaciones dobles: confirmación concurrente descuenta stock una sola vez.
- Errores de concurrencia: reintentos Serializable y 409 controlado tras agotar intentos (`serializable-transaction.spec.ts`).
- Ejecutable con MIME de imagen: rechazado con 415 (`files.service.spec.ts`).
- Auditoría crítica dentro de la transacción: pruebas de fallo que verifican rollback de stock, estado y auditoría en ventas y compras.
- Aislamiento: las pruebas de integración solo leen `TEST_DATABASE_URL`; se usó `developer_platform_test` en el puerto 5434. No se usó la base de `.env` (puerto 5433).
- CLI (`tooling/cli`): sin cambios en la rama. Multiempresa: sin cambios.

### Riesgos
- Rotación: si dos refrescos pierden la carrera, se revoca toda la familia, incluido el token ganador.
- Archivos: se escribe en disco antes del registro en BD; un fallo deja un archivo huérfano. La auditoría de subida va fuera de transacción.
- Ventas/compras: las líneas se leen fuera de la transacción; riesgo bajo porque solo se editan en borrador.
- Reintentos Serializable sin backoff; bajo alta contención devuelven 409 y el cliente debe reintentar.
- El limitador de login es en memoria: se reinicia con el proceso.

### Pendientes
- Medición de 20.000 ventas y compras: no reproducida en esta validación.
- Agregaciones en memoria de `sales.summary` y `purchases.summary`.
- Commit y push: pendientes de autorización. Fase 2: no iniciada.

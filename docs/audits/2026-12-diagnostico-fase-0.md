# Diagnóstico técnico — Fase 0

Fecha: 3 de diciembre de 2026. Rama `main`. Alcance: solo lectura del código, sin cambios funcionales, sin migraciones, sin actualizar dependencias.

## 1. Estado real del repositorio

- Monorepo pnpm + Turborepo. Apps: `apps/api` (NestJS + Prisma), `apps/web` (Next.js). Paquetes: `design-system`, `config-*`, `ui`, `layouts`, `api-client`. Tooling: `tooling/cli` (`@saint333/create-app`) y `tooling/templates/app`.
- Backend: 19 módulos bajo `apps/api/src/modules` (auth, users, roles, permissions, audit, notifications, files, health, categories, products, variants, warehouses, inventory, customers, suppliers, purchases, sales, reports).
- Persistencia: un único `schema.prisma` con 22 modelos. No existe la entidad `Organization` ni ningún campo `organizationId`.
- Documentación: 25 ADR, `docs/modules/*`, `docs/architecture/modular-system.md`. `docs/audits/` no existía; se crea con este informe.

## 2. Resultados de ejecución

Comandos ejecutados desde la raíz (`pnpm run …`), salida completa en logs temporales:

| Comando | Resultado |
|---|---|
| `pnpm run typecheck` | **Exit 0** (turbo + `tsc --noEmit` raíz) |
| `pnpm run lint` | **Exit 0** |
| `pnpm run test` | **Exit 0**. Tests ejecutados: CLI 18/18, `ui` 47/47, `api-client` 2/2, `web` 19/19, `api` 18 suites pasadas. **7 suites de `api` omitidas** (ver §3.1) |
| `pnpm run build` | **Exit 0**, 6 tareas correctas |
| `npx prisma validate` (en `apps/api`) | **Válido** |
| Tests de integración contra PostgreSQL | **No ejecutados.** Requieren `TEST_DATABASE_URL` |
| E2E Playwright (`pnpm run test:e2e`) | **No ejecutado.** Arranca `web` en `:3000`, que no estaba levantado |

Limitaciones del diagnóstico: no se ejecutó la batería de integración ni E2E, así que las afirmaciones sobre idempotencia y concurrencia se basan en lectura de código, no en pruebas de carrera. Hay un PostgreSQL 17 en `:5433` (contenedor `starter-kit-david-postgres-1`) y otro 16 en `:5432` (`merma-db`); son bases ajenas al proyecto y no se usaron para no alterar sus datos. Para ejecutar la integración hace falta una base de desarrollo propia (ver backlog P0-1).

## 3. Problemas confirmados

### 3.1 Pruebas de integración sin ejecutar por defecto
Los 7 suites `*.integration.spec.ts` (clientes, inventario, compras, ventas, variantes, proveedores, reportes) usan `describeIfDb = testUrl ? describe : describe.skip`. En un `pnpm test` normal se omiten en silencio, por lo que el "verde" de `api` no cubre la integridad real. Es un fallo de verificación, no de producto.

### 3.2 Rotación de refresh token no atómica (concurrencia)
`SessionService.rotate` (`apps/api/src/modules/auth/application/session.service.ts`) hace `findUnique` → comprueba `revokedAt` → `update` → `issue`, sin transacción ni actualización condicional. Dos peticiones simultáneas con el mismo refresh token pasan ambas la comprobación y obtienen dos tokens válidos en la misma familia. Eso anula la detección de reutilización que describe el ADR 007. Corrección prevista: `updateMany({ where: { id, revokedAt: null } })` y exigir `count === 1`, o una transacción.

### 3.3 Inventario: Serializable sin reintento
`InventoryService.createMovement` y `createMovementBatch` usan `Serializable`, pero no reintentan el error de serialización de PostgreSQL (`P2034`). Con dos salidas concurrentes del mismo producto, una falla con 500 en vez de un 409 controlado o un reintento. El saldo no queda negativo (el aislamiento lo impide), pero la respuesta es incorrecta. Además, `balanceWithin` suma todos los movimientos del producto en el almacén en cada salida: coste O(n) que crecerá con el histórico.

### 3.4 Confirmación de venta/compra no atómica con el cambio de estado
`SalesService.confirm` y `PurchasesService.receive` llaman a `inventory.createMovementBatch` (una transacción propia) y **después** hacen `prisma.sale.update` / `purchase.update` en otra. Si el segundo paso falla (caída, error de red), el inventario ya descontó y la venta sigue en `DRAFT`. Un reintento sí es seguro gracias a la idempotencia por `sale:<id>:<line>`, pero la inconsistencia es visible mientras tanto y la auditoría puede quedar incompleta. Corrección: mover la actualización de estado dentro de la misma transacción de Prisma (requiere que `createMovementBatch` acepte un `tx` externo).

### 3.5 Auditoría fuera de la transacción
`audit.record` se llama después de la mutación, sin transacción compartida. Un fallo entre ambas deja cambios sin registro. Aceptable como decisión, pero no está documentado como tal.

### 3.6 Multiempresa inexistente
No hay `Organization`, ni `organizationId` en ninguna tabla, ni filtro de aislamiento. Las consultas de `Product`, `Sale`, `Customer`, etc. son globales. El ADR 006 deja la estrategia en pendiente.

## 4. Riesgos potenciales

- **Unicidad global de `number` (ventas y compras) y `sku`**: correcto para una sola empresa; en multiempresa colisionaría entre organizaciones. Hay que pasar a `@@unique([organizationId, number])`.
- **`Decimal` en precios y costes** con `(12,2)`: correcto, pero `summary` de reportes suma `Prisma.Decimal` en memoria por cada venta confirmada; en periodos grandes cargará todas las líneas. Debe pasar a una agregación SQL.
- **Listados sin límite de página** en `reports.summary`: la agregación de inventario (`getStock`) hace `groupBy` sobre todo el histórico en cada llamada.
- **`ADJUSTMENT` negativo no pasa por la comprobación de saldo.** El DTO admite deltas negativos (`quantity` distinto de cero, con signo) y `signedQuantity` los devuelve tal cual. Sin embargo, la comprobación `if (delta < 0)` de `createMovement` y `createMovementBatch` sí se aplica a cualquier movimiento con delta negativo, así que un ajuste de −N también se rechaza si deja el saldo bajo cero. El riesgo que queda es que el saldo previo se lee dentro de la transacción, pero sin bloqueo de fila: depende solo del nivel Serializable (ver §3.3). Verificar con prueba de integración antes de cerrarlo.
- **Subida de archivos**: la validación se hace por `mimeType` declarado por el cliente, no por contenido (magic bytes). Un `.exe` declarado como `image/png` pasa.
- **Rate limiting de login**: configurado con `LOGIN_THROTTLE_LIMIT`, pero no se ha comprobado su cobertura en refresh.

## 5. Funcionalidades incompletas

- Recuperación de contraseña autoservicio: pendiente (AGENTS.md §17, cambio autenticado por ADR 011).
- Tests de integración y E2E de compras/ventas en CI: no verificados en este diagnóstico.
- Transferencias entre almacenes: listadas en el CLI (`transfers`) pero sin módulo en `apps/api`.
- Unidades de medida (`units`) y organizaciones (`organizations`): en el catálogo del CLI, sin implementación en `apps/api`.
- Generación real de módulos: `generateProject` copia la plantilla y escribe `platform.config.json` con la lista de módulos, pero **no añade código de los módulos**. La selección es solo configuración (ADR 017).

## 6. Problemas de arquitectura

1. **Catálogo del CLI y módulos reales desalineados.** `tooling/cli/src/modules.ts` define 18 identificadores, de los cuales `units`, `organizations`, `movements` y `transfers` no existen en el backend; y `inventory` agrupa lo que el backend separa en varios módulos. Un usuario puede pedir módulos que no producen código.
2. **Versiones del CLI fijadas a mano** (`PUBLISHED_VERSIONS`) y duplicadas en `tooling/templates/app/package.json` con placeholders. No hay verificación automática contra el registro.
3. **`PrismaService` importado directamente** desde `infrastructure/prisma/prisma.module` en módulos de negocio. Cumple las reglas de módulo, pero no hay barrera técnica que impida que un módulo lea tablas de otro (p. ej., `SalesService` llama a `prisma.sale` y a `prisma.customer` indirectamente; `purchases` lee `supplier` vía servicio, bien, pero `reports` lee tablas de otros módulos mediante sus servicios; revisar uso de `prisma` directo fuera de su módulo).
4. **Consultas `getById` de otros módulos dentro de validaciones** (`validateReferences` en ventas hace N consultas por línea): N+1 sin necesidad.
5. **Generated Prisma client dentro de `src/infrastructure/prisma/generated`** y commiteado en el árbol de código; conviene confirmar que está ignorado en Git o generado en `postinstall`.

## 7. Propuesta de migración multiempresa

**Decisión base (de la solicitud):** single tenant y multi tenant comparten el mismo código. La diferencia es configuración y una columna de aislamiento, no una bifurcación del código.

Propuesta por pasos, cada uno con su migración:

1. **Organización predeterminada en single tenant.** Añadir modelo `Organization` (id, name, slug, isActive) y crear una sola fila en el seed. Sin cambiar comportamiento visible.
2. **Columna `organizationId` no nula en tablas de negocio**, con la organización predeterminada como valor de la migración de relleno. Claves únicas pasan a compuestas: `@@unique([organizationId, sku])`, `@@unique([organizationId, number])`, etc.
3. **Contexto de organización en backend.** Un guard resuelve `organizationId` desde el usuario autenticado (nunca desde el cliente). Los repositorios/servicios reciben el contexto y lo añaden a cada `where` y `data`.
4. **Aislamiento en base de datos.** Una opción es RLS de PostgreSQL con `SET LOCAL app.organization_id` dentro de cada transacción. Decidir en ADR nuevo (ADR 006 lo tiene pendiente). Mientras tanto, el filtro en servicios se verifica con pruebas de integración que intentan leer datos de otra organización.
5. **Modo por configuración.** Variable `PLATFORM_TENANCY=single|multi`. En `single`, el guard asigna siempre la organización predeterminada y la API no expone endpoints de administración de organizaciones.

Lo que **no** se hace: duplicar módulos, duplicar esquemas ni crear un servicio separado por tenant.

## 8. Propuesta de arquitectura de módulos

- Un módulo de negocio = carpeta en `apps/api/src/modules/<nombre>` con `index.ts` público, servicio, controlador, DTOs y tests. Ya es el patrón actual; se mantiene.
- Cada módulo declara en un manifiesto (`module.manifest.ts` o en `platform.config.json`) sus **dependencias**, **permisos**, **modelos Prisma** y **rutas de frontend**. El CLI usa ese manifiesto como fuente única en lugar de la lista codificada de `modules.ts`.
- La generación copia, para cada módulo seleccionado, sus archivos de backend, frontend, pruebas y su fragmento de `schema.prisma` y de permisos (seed). Un script de composición reemplaza `__MODULES__` por imports reales.
- Sin plugins dinámicos ni carga en runtime: la generación es estática, de acuerdo con AGENTS.md ("no crear abstracciones prematuras").

## 9. Propuesta de evolución del CLI

1. Hacer que `modules.ts` lea los manifiestos de módulo en lugar de una lista propia (elimina la desalineación de §6.1).
2. Eliminar de la lista los módulos sin implementación (`units`, `organizations`, `movements`, `transfers`) hasta que existan; o marcarlos como "no disponible" con error explícito.
3. Generar código real: copiar `apps/api/src/modules/<m>`, `apps/web/features/<m>` y su bloque de Prisma, reescribiendo imports.
4. Verificar la generación con la prueba que ya existe en `tooling/cli` más una prueba que compile la aplicación generada (typecheck) para cada combinación de módulos de referencia.
5. Versiones: leerlas de `package.json` de los paquetes publicados en lugar de constantes, o validarlas en CI.

## 10. Backlog por prioridad

| Prio | Tarea | Motivo |
|---|---|---|
| P0 | Verificar con prueba de integración el ajuste negativo concurrente (§4) | Riesgo de saldo negativo no confirmado por ejecución |
| P0 | Hacer atómica la rotación de refresh (§3.2) | Detección de reutilización rota |
| P0 | Ejecutar integración contra una BD de desarrollo dedicada y hacer que CI falle si `TEST_DATABASE_URL` no está (§3.1) | Las pruebas de integración hoy no corren |
| P1 | Estado de venta/compra en la misma transacción que el movimiento (§3.4) | Inconsistencia tras fallo parcial |
| P1 | Reintento o 409 ante `P2034` en inventario (§3.3) | Respuesta 500 en concurrencia |
| P1 | Ejecutar E2E (`pnpm run test:e2e`) con web y api levantados | No verificado |
| P2 | Validación de contenido de archivos (magic bytes) (§4) | Subidas con MIME falso |
| P2 | Agregaciones SQL en reportes y saldo (§4) | Escalabilidad. Verificado: el saldo ya agrega con `groupBy`; `sales.summary` y `purchases.summary` cargan todas las líneas del periodo para sumar en memoria. Medido con 20.000 ventas de 2 líneas en la base de test: `sales.summary` tarda 134–339 ms (primera ejecución más lenta). Compras: 20.000 compras de 2 líneas tardan 202–280 ms. Mismo orden de magnitud. Volumen bajo para el caso real; no se reescribe hasta que el volumen lo justifique. Prisma no suma `cantidad × precio` en `aggregate`. |
| P2 | Diseño de organizaciones (ADR nuevo) y migración §7 | Multiempresa |
| P3 | Alinear catálogo del CLI con módulos reales (§6.1) | Selección engañosa |
| P3 | Generación real de módulos (§8, §9) | Funcionalidad del CLI |

## 11. Archivos que se modificarían por fase

- **P0 ajuste / saldo:** `inventory.integration.spec.ts` (solo pruebas; el código solo cambiaría si la prueba falla).
- **P0 rotación:** `apps/api/src/modules/auth/application/session.service.ts`, `session.service.spec.ts`.
- **P0 CI integración:** `apps/api/package.json`, `.github/workflows/ci.yml`, `docs/development/commands.md`.
- **P1 transacción venta/compra:** `sales/sales.service.ts`, `purchases/purchases.service.ts`, `inventory/inventory.service.ts` (aceptar `tx`), sus pruebas de integración.
- **P2 multiempresa:** `apps/api/prisma/schema.prisma` + nueva migración, `common/guards/*`, todos los servicios de negocio, `docs/decisions/` (ADR nuevo).
- **P3 CLI:** `tooling/cli/src/modules.ts`, `generate.ts`, `tooling/templates/app/*`, `tooling/cli/src/*.test.ts`.

## 12. Pruebas necesarias por cambio

- **Ajuste / saldo:** integración: ajuste negativo que deja saldo < 0 → 409; ajuste positivo → suma; saldo final = suma de movimientos; dos ajustes negativos concurrentes que juntos superan el saldo → uno rechazado.
- **Rotación:** unitaria: dos `rotate` simultáneos con el mismo token → exactamente uno tiene éxito; el otro revoca la familia.
- **Concurrencia inventario:** integración con dos salidas paralelas que suman más que el saldo → una 409, nunca saldo negativo, nunca 500.
- **Venta/compra atómica:** integración con fallo inyectado tras el movimiento → sin movimiento huérfano y estado coherente.
- **Multiempresa:** integración con dos organizaciones → una no ve ni modifica los datos de la otra, incluso con ID ajeno.
- **CLI:** la prueba actual de `generate.test.ts` más typecheck de la aplicación generada por combinación de módulos.
- **E2E:** login, navegación protegida y control de permisos, tal como exige AGENTS.md §12.

## 13. Errores existentes frente a riesgos de cambios futuros

- **Existentes (confirmados):** §3.1 pruebas de integración omitidas; §3.2 rotación no atómica; §3.4 estado desacoplado del movimiento; §6.1 catálogo del CLI desalineado; §6.4 N+1 en validación de ventas.
- **Riesgo a verificar (no confirmado por ejecución):** §4 `ADJUSTMENT` negativo concurrente. Debe confirmarse con una prueba de integración antes de tratarlo como error.
- **Riesgos de futuras modificaciones:** unicidad global de número y SKU, y agregaciones en memoria, que solo se vuelven problemáticos al introducir multiempresa o volúmenes altos.

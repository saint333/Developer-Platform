# Fase 2: multiempresa con aislamiento por organización

Rama: `feature/phase-2-multi-tenancy`. Decisión de diseño: [ADR 026](../decisions/026-multiempresa.md). Sustituye la diferencia de [ADR 006](../decisions/006-multitenancy.md).

## 1. Qué se entregó

- **Modo de tenancy** `TENANCY_MODE=single|multi`, validado al arrancar.
- **Organizaciones y membresías:** modelos `Organization` y `OrganizationMember` (única por organización y usuario).
- **Contexto centralizado:** `OrganizationContextService.resolve` valida la cabecera `X-Organization-Id` contra una membresía `ACTIVE` en backend, nunca confía en el cliente.
- **`organizationId` obligatorio** en productos, categorías, variantes, almacenes, inventario, clientes, proveedores, compras, ventas, reportes, auditoría y archivos, con unicidades compuestas y claves foráneas compuestas.
- **Migración con backfill** (`20261204120000_add_multi_tenancy`) y corrección de cascada de variantes (`20261204130000_variants_cascade_product`).
- **Endpoints de solo lectura** `GET /organizations/context` y `GET /organizations/me` para el selector.
- **Selector en el frontend** solo en modo multi, con `X-Organization-Id` enviado desde `AuthProvider` en cada petición. La organización elegida se guarda en `sessionStorage`.

## 2. Migración

- Creación de `Organization` y `OrganizationMember`; backfill de todas las tablas de negocio a la organización predeterminada `00000000-0000-4000-8000-000000000001`.
- Los usuarios existentes pasan a ser miembros `ACTIVE`.
- Se verificó sobre base vacía y sobre base con datos previos: backfill correcto, sin drift tras `prisma migrate deploy`.
- Se verificó que la clave foránea compuesta rechaza referencias entre organizaciones y que un SKU repetido se acepta entre organizaciones y se rechaza dentro de la misma.
- El seed es idempotente.
- No se ejecutó contra producción (no existe entorno de producción en este repositorio).

## 3. Verificaciones ejecutadas

| Comprobación | Resultado |
|---|---|
| Unitarias API (`pnpm run test`) | 19 suites, 117 pruebas en verde |
| Integración API contra PostgreSQL 17 (contenedor aislado en el puerto 5435) | 9 suites, 43 pruebas en verde, incluidas 14 de aislamiento |
| Typecheck API (`tsc --noEmit`) | sin errores |
| Typecheck web (`tsc --noEmit`) | sin errores |
| Tests web (Vitest) | 8 archivos, 19 pruebas en verde |

Las pruebas de aislamiento cubren, en modo `single` y `multi`:

- Lectura, modificación y desactivación de productos, clientes, proveedores, ventas y compras de otra organización: responden 404.
- Almacén de otra organización en un movimiento o en una venta: rechazado.
- Cliente o proveedor de otra organización en una venta o compra: rechazado.
- Stock de otra organización: no visible en el resumen de inventario.
- Reporte de una organización sin datos de la otra.
- Cabecera ausente o inválida en `multi` (400), usuario sin membresía (403) y membresía `ACTIVE` (acceso).

## 4. Limitaciones y pendientes

- **E2E de Playwright ejecutado** contra la base `developer_platform` (5433, migrada y con seed): 2 pruebas en verde (`e2e/auth.spec.ts`). Las pruebas de interfaz del selector de organización no existen todavía; el selector no se ha probado en un navegador.
- **Sin prueba explícita de borrado:** el dominio no ofrece borrado físico; se usa desactivación (`updateStatus`), que sí está cubierta.
- **Corrección de cálculo en `sales.summary` y `purchases.summary`:** leer las líneas anidadas desde `sale` o `purchase` duplicaba filas con Prisma (20.000 ventas daban 800.000 en vez de 400.000). Ahora cada resumen cuenta las ventas o compras con `count` y lee las líneas directamente con `saleLine` o `purchaseLine`, filtrando por organización y por el estado y la fecha de la cabecera.
- **Pruebas de regresión:** `summary cuenta cada línea una sola vez y coincide con la suma SQL` en ventas (30 ventas con 2 líneas) y en compras (30 compras con 2 líneas). En ventas se comprobó que falla con el código anterior y pasa con el corregido. En compras la prueba pasa también con el código anterior: el duplicado no se reproduce con estos datos, así que esa prueba no detecta el bug de compras. El código de compras se corrigió igualmente por coherencia con ventas, pero el bug de compras no está demostrado.
- **Rendimiento medido** (base temporal PostgreSQL 17, 20.000 ventas confirmadas y 20.000 compras recibidas, una línea cada una, 5 ejecuciones): `sales.summary` mediana ~81 ms; `purchases.summary` mediana ~79 ms. Totales comprobados en SQL: ventas 40.000 unidades / 400.000; compras 40.000 unidades / 160.000. Medición en un equipo de desarrollo, no en producción.
- **RLS** no se implementa. Se evaluará en un ADR propio con su diseño de transacciones y pool (ADR 026).
- **Administración de organizaciones** (crear, editar, invitar) no existe en la interfaz; las organizaciones se crean por datos o seed.
- Los cambios no están commiteados.

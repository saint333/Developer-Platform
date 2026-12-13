# Implementación de RLS multiempresa y estado de AUD-013

Fecha: 2026-12-13. Alcance: `apps/api` de la plataforma. Complementa ADR 046 y sustituye la sección F
de `2026-12-certificacion-final-produccion.md`.

## Resumen

AUD-013 pasa de **no resuelto** a **parcialmente resuelto**. La plataforma ya no depende solo de que
cada servicio filtre por organización: PostgreSQL aplica las políticas. El generador también la
propaga, así que una aplicación nueva nace protegida. Lo que impide cerrar el hallazgo es la
ejecución en remoto del CI y el E2E por UI, no la cobertura del código.

## Qué se ha implementado

| Archivo | Función |
|---|---|
| `apps/api/src/infrastructure/prisma/tenant-context.ts` | `TENANT_SCOPED_MODELS`, `AsyncLocalStorage`, `applyTenantContext`, `MissingTenantContextError` |
| `apps/api/src/infrastructure/prisma/prisma.service.ts` | Facade: enruta los modelos al cliente transaccional, sobreescribe `$transaction`, comprueba RLS al arrancar |
| `apps/api/src/infrastructure/prisma/tenant-unit-of-work.ts` | `run` y `runSerializable`; reutiliza la unidad abierta en lugar de anidar transacciones |
| `apps/api/src/common/interceptors/tenant-context.interceptor.ts` | Abre una unidad por petición con `request.user` |
| `apps/api/prisma/migrations/20261213090000_rls_multi_tenant/migration.sql` | Esquema `app`, funciones `current_org`/`current_user`, políticas, `ENABLE` + `FORCE`, FK compuestas |
| `apps/api/scripts/setup-db-roles.ts` | Provisión idempotente del rol de runtime |
| `apps/api/scripts/check-rls-coverage.ts` | Verificación de cobertura y de privilegios del rol |
| `apps/api/src/infrastructure/prisma/rls.integration.spec.ts` | 17 pruebas de aislamiento contra PostgreSQL real |

Modificados: `auth.service.ts` (login, refresh y logout con contexto vacío explícito),
`jwt.strategy.ts` (contexto de identidad), `serializable-transaction.ts`, `app.module.ts`,
`prisma.module.ts`, `env.ts` (`MIGRATE_DATABASE_URL`, `REQUIRE_RLS`), `prisma.config.ts`,
`prisma/seed.ts`, `scripts/check-db.ts`, `package.json` (`db:roles`, `db:check-rls`).

## Verificaciones ejecutadas y su resultado

| Verificación | Comando | Resultado |
|---|---|---|
| Typecheck | `pnpm run typecheck` | Verde |
| Lint | `pnpm run lint` | Verde |
| Pruebas unitarias | `pnpm run test` | 25 suites, 169 pruebas en verde |
| Build | `pnpm run build` | Verde |
| Migraciones sobre PostgreSQL 17 | `pnpm run db:deploy` | Migración RLS aplicada |
| Provisión de roles | `pnpm run db:roles` | `app_runtime` creado, sin privilegios elevados |
| Cobertura RLS | `pnpm run db:check-rls` | 22 modelos clasificados, 18 tablas con RLS y FORCE |
| Pruebas de aislamiento | ver `2026-12-pruebas-aislamiento-rls.md` | 17/17 en verde |
| Regresión de integración | `pnpm run test:integration` | 13 suites, 94 pruebas en verde |
| Drift de Prisma | `pnpm run db:check-drift` | «No difference detected» |
| Arranque con `REQUIRE_RLS=true` | API en modo `multi` y `single` | Arranca y sirve peticiones |
| Aislamiento HTTP real | producto de A invisible en B | Correcto |
| Flujo de negocio bajo RLS | inventario 10 → venta 3 → stock 7 | Correcto |

Fallos encontrados y corregidos durante la implementación:

1. `audit_logs` con `INSERT ... RETURNING` exigía visibilidad de la fila insertada: la política de
   lectura se amplió a `organization_id IS NULL` cuando el contexto está vacío.
2. La suite RLS conectaba con el rol propietario desde `DATABASE_URL` heredado del `.env`: ahora fija
   la URL de runtime al arrancar y falla si no existe.

## Generador y aplicaciones generadas (segunda entrega)

La protección viaja al proyecto generado:

- `tooling/cli/src/generation/rls.ts` divide la migración de la plataforma en `<base>_rls_context`
  (esquema `app` y funciones, siempre) y `<base>_rls_<módulo>` (políticas de las tablas del módulo).
  Una tabla fuera de la composición no deja sentencias huérfanas; una composición nueva añade su
  migración sin tocar las anteriores (ADR 037).
- La migración de la plataforma dejó de usar un bloque `DO`: tiene una sentencia explícita por
  tabla, que es lo que permite filtrarla sin interpretar SQL dinámico. Se volvió a aplicar desde
  cero y las 17 pruebas de RLS y las 94 de integración siguen en verde.
- `tooling/cli/src/generation/prisma-service.ts` adapta el facade a la composición. Sin ello, un
  proyecto sin ventas no compila `PrismaClient["saleLine"]`: era un fallo real de la primera
  entrega, detectado al generar la app de prueba.
- Contexto, unidad de trabajo, interceptor, `setup-db-roles.ts` y `check-rls-coverage.ts` están en
  `PLATFORM_SHARED_FILES`; `.env.example` genera las cuatro variables nuevas y `package.json`,
  README y CI del proyecto exponen y usan `db:roles` y `db:check-rls`.

Verificación real con `create-saintstack-app app-rls --modules=core,products`:

| Paso | Resultado |
|---|---|
| Generación | 182 archivos, 13 modelos, 21 migraciones (17 + 4 de RLS) |
| `pnpm install` | correcto (37 s) |
| `pnpm db:deploy` | 21 migraciones aplicadas en PostgreSQL 17 |
| `pnpm db:roles` | `app_runtime` sin privilegios elevados, 7/7 tablas protegidas |
| `pnpm db:check-rls` | 13 modelos clasificados, 9 tablas con RLS y FORCE |
| `pnpm db:seed` | administrador inicial creado |
| `pnpm --filter ./apps/api typecheck` | verde |
| `pnpm --filter ./apps/api build` | verde |
| `pnpm --filter ./apps/api test` | 13 suites, 84 pruebas |
| API real con `REQUIRE_RLS=true` | arranca, login y consultas correctos |
| Aislamiento en la base del proyecto | sin contexto 0 filas, organización A 1, organización B 0, escritura cruzada rechazada |

**Fallo abierto y ajeno a RLS:** el `typecheck` de `apps/web` del proyecto generado falla en
`features/catalog/*-form.tsx` porque `react-hook-form@^7.92.0` resuelve 7.93.0 en una instalación
nueva y cambia los genéricos de `useForm`. El monorepo usa 7.92.0 del lockfile. No lo introduce este
cambio y no se ha corregido aquí; queda registrado como AUD013-07.

## Lo que no está hecho

- **CI.** El job `rls-isolation` de `.github/workflows/ci.yml` está escrito y revisado, pero **no se
  ha ejecutado en GitHub Actions** en esta sesión (no se hizo push). Solo se ha ejecutado el
  equivalente en local.
- **E2E por UI** en modo RLS y **medición de rendimiento** con el pool real (dos conexiones por
  petición en flujos Serializable).
- **Composición `comercio`** completa: la prueba real es `core,products`.
- **Modo `single`** probado solo con login y listado; no con escrituras cruzadas (no aplica: en
  `single` hay una sola organización).
- **`upgrade` en proyectos ya generados**: no traslada las migraciones RLS de esta entrega; hay que
  regenerar o añadirlas a mano.

## Dictamen

- Para la plataforma: **RLS operativo y verificado con PostgreSQL real y rol de runtime**.
- Para AUD-013: **parcialmente resuelto**. El criterio «la base impide leer o escribir datos de otra
  organización» se cumple en la plataforma y en las aplicaciones generadas con esta versión. Falta
  la evidencia en remoto (CI) y por UI.
- Sigue **NO APROBADA PARA PRODUCCIÓN** por los motivos ya registrados en
  `2026-12-certificacion-final-produccion.md` (despliegue, alertas, TLS, backups) más los pendientes
  de esta entrega.

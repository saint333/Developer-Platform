# RLS multiempresa: operación y verificación

Implementación de ADR 046 y cierre parcial de AUD-013. Explica cómo se activa, cómo se comprueba y
qué no cubre todavía.

## Modelo

| Pieza | Archivo |
|---|---|
| Contexto por petición (`AsyncLocalStorage`) | `apps/api/src/infrastructure/prisma/tenant-context.ts` |
| Unidad de trabajo (`run` / `runSerializable`) | `apps/api/src/infrastructure/prisma/tenant-unit-of-work.ts` |
| Facade de Prisma con contexto obligatorio | `apps/api/src/infrastructure/prisma/prisma.service.ts` |
| Interceptor que abre la unidad | `apps/api/src/common/interceptors/tenant-context.interceptor.ts` |
| Políticas y funciones SQL | `apps/api/prisma/migrations/20261213090000_rls_multi_tenant/migration.sql` |
| Provisión de roles | `apps/api/scripts/setup-db-roles.ts` |
| Cobertura RLS de todas las tablas | `apps/api/scripts/check-rls-coverage.ts` |
| Pruebas de aislamiento | `apps/api/src/infrastructure/prisma/rls.integration.spec.ts` |

Cada petición autenticada abre una transacción con `set_config('app.organization_id', …, true)` y
`set_config('app.user_id', …, true)`. Como el `true` es local a la transacción, una conexión
reutilizada del pool no conserva el contexto de la petición anterior. Los modelos con
`organization_id` **no pueden consultarse fuera de una unidad de trabajo**: lanzan
`MissingTenantContextError` en lugar de devolver cero filas.

## Variables

```text
DATABASE_URL=postgresql://app_runtime:<password>@host:5432/db   # runtime, sujeto a RLS
MIGRATE_DATABASE_URL=postgresql://<owner>:<password>@host:5432/db  # migraciones y seeds
REQUIRE_RLS=true            # producción: el arranque falla si falta una política
RLS_RUNTIME_DB_USER=app_runtime
RLS_RUNTIME_DB_PASSWORD=<mínimo 16 caracteres>
```

## Puesta en marcha desde cero

```bash
cd apps/api
pnpm run db:deploy                                  # rol propietario
MIGRATE_DATABASE_URL="postgresql://owner:...@host:5432/db" \
  DB_RUNTIME_PASSWORD="<16+ caracteres>" pnpm run db:roles
MIGRATE_DATABASE_URL="postgresql://owner:...@host:5432/db" \
  DATABASE_URL="postgresql://app_runtime:<password>@host:5432/db" \
  RLS_RUNTIME_ROLE=app_runtime pnpm run db:check-rls
DATABASE_URL="postgresql://app_runtime:<password>@host:5432/db" REQUIRE_RLS=true pnpm run start:prod
```

`db:roles` es idempotente: si el rol existe, revoca cualquier privilegio elevado que hubiera quedado
de una provisión anterior. `db:check-rls` falla si un modelo con `organization_id` no tiene RLS,
`FORCE ROW LEVEL SECURITY`, política y `GRANT` para el rol de runtime.

El arranque hace su propia comprobación (`PrismaService.onModuleInit`): recorre todas las tablas de
la base con columna `organization_id` y falla si alguna no tiene RLS, `FORCE ROW LEVEL SECURITY` o
alguna política. También rechaza un rol superusuario, con `BYPASSRLS` o propietario de esas tablas.
No se limita a una lista de tablas conocidas: un módulo nuevo sin políticas no pasa inadvertido.

## Semilla y operaciones de plataforma

Con `FORCE ROW LEVEL SECURITY` el propietario también queda sujeto a las políticas:

- `prisma/seed.ts` ejecuta todo en una transacción que fija `app.organization_id` en la organización
  predeterminada y `app.seeding = 'on'`. Esa marca es local a la transacción y solo permite crear
  filas globales (el rol de sistema con `organization_id` nulo); el runtime nunca la fija.
- La auditoría toma la organización del contexto cuando la entrada no la indica, así que
  `changePassword`, `revokeSession` o la creación de permisos escriben en la organización activa.
- Alta de organización y cambio de estado (`organizations.admin`) cambian el contexto de la
  transacción a la organización afectada antes de la membresía, el rol y la auditoría.

## Pruebas

```bash
cd apps/api
TEST_DATABASE_URL="postgresql://owner:...@host:5432/db" \
RLS_TEST_DATABASE_URL="postgresql://app_runtime:<password>@host:5432/db" \
JWT_SECRET="<32+ caracteres>" \
node --experimental-vm-modules node_modules/jest/bin/jest.js \
  --config jest.integration.config.js --runInBand src/infrastructure/prisma/rls.integration.spec.ts
```

Resultado esperado: 17 pruebas en verde. `test:integration` completa suma esta suite (99 pruebas).
El job `rls-isolation` de `.github/workflows/ci.yml` ejecuta lo mismo con PostgreSQL 17.

## Aplicaciones generadas

`create-saintstack-app` aplica la misma protección: copia el contexto, el facade, el interceptor y
los scripts, y genera una migración RLS por módulo a partir de la de la plataforma.

```bash
pnpm db:deploy      # migraciones del proyecto (incluye las de RLS)
pnpm db:roles       # crea el rol de runtime y lo deja sin privilegios elevados
pnpm db:check-rls   # falla si una tabla con organización no tiene políticas
pnpm db:seed
```

Verificado con una app `core,products` real: 22 migraciones aplicadas en PostgreSQL 17, `db:roles`
con 7/7 tablas protegidas, `db:check-rls` con 13 modelos y 9 tablas con RLS y FORCE, seed correcto,
typecheck y build del API en verde, 84 pruebas del API en verde y aislamiento comprobado en la base
del proyecto (sin contexto 0 filas, organización A 1 fila, organización B 0 filas, escritura cruzada
rechazada).

## Límites conocidos

- Las composiciones **no** se han probado todas: la verificación real es `core,products`. La
  composición `comercio` completa queda pendiente.
- Un proyecto generado con la versión anterior del CLI no recibe las migraciones RLS por `upgrade`
  todavía; hay que regenerar o añadirlas a mano.
- Los flujos Serializable (inventario, ventas y compras) abren una segunda conexión por petición.
  Con el pool por defecto el riesgo es de agotamiento bajo carga alta; medir antes de producción.
- Las tablas globales (`users`, `sessions`, `organizations`, `permissions`) no llevan RLS porque la
  identidad y la pertenencia se resuelven antes de conocer la organización. Su acceso está limitado
  a los módulos de identidad.
- RLS no sustituye la autorización por permisos: solo garantiza que la organización del contexto no
  pueda leer ni escribir filas de otra.

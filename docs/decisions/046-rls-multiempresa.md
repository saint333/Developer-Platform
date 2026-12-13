# 046 — RLS multiempresa obligatorio (AUD-013)

## Estado

Implementado en `apps/api` y en el generador; verificado contra PostgreSQL 17 con dos roles reales
en la plataforma y en una aplicación generada con `core,products`. AUD-013 sigue **parcialmente
resuelto** solo por lo que falta fuera de este cambio: ejecutar el job de CI en remoto y el E2E por
UI en modo RLS.

Complementa a ADR 042, que dejó RLS evaluado y no implementado.

## Contexto

ADR 042 mantuvo la defensa en servicios: cada método público recibe `organizationId` y filtra.
AUD-013 exige que un olvido de filtro no pueda filtrar datos. La condición que faltaba era tener un
rol de base de datos distinto del propietario, sin `BYPASSRLS`, y un contexto de sesión por
transacción.

## Decisión

1. **Contexto por petición con `AsyncLocalStorage`.** `TenantContextInterceptor` abre una unidad de
   trabajo por petición autenticada con `organizationId` y `userId` del token ya validado. La
   organización nunca sale del cuerpo ni de una cabecera sin validar.
2. **`set_config` local.** Dentro de `prisma.$transaction` se ejecuta
   `app.organization_id` / `app.user_id` con `set_config(..., true)`: es local a la transacción y
   desaparece al terminar. Una conexión reutilizada del pool no hereda contexto.
3. **Facade `PrismaService`.** Los 22 modelos se enrutan al cliente transaccional. Los 18 modelos con
   `organization_id` lanzan `MissingTenantContextError` si se consultan fuera de una unidad de
   trabajo: el fallo es visible, no devuelve cero filas.
4. **`$transaction` sobreescrito.** Dentro de una unidad reutiliza el cliente abierto (un array se
   ejecuta en orden y el callback recibe el mismo `tx`), sin transacciones anidadas.
   `runSerializable` abre su propia transacción Serializable heredando el contexto: inventario,
   ventas y compras usan una segunda conexión por petición, riesgo de pool documentado.
5. **Migración `20261213090000_rls_multi_tenant`.** Esquema `app` con `app.current_org()`,
   `app.current_user()` y `app.seeding()`; políticas de lectura y escritura por tabla; `ENABLE` +
   `FORCE ROW LEVEL SECURITY`. El propietario del esquema también queda sujeto a RLS, así que la
   semilla fija su contexto (`app.organization_id` de la organización predeterminada y
   `app.seeding = 'on'`) y es la única que puede crear el rol de sistema global.
6. **Roles.** `rlsowner` (propietario, migraciones y seeds, superusuario local) y `app_runtime`
   (runtime: `NOSUPERUSER`, `NOBYPASSRLS`, sin propiedad de tablas). `pnpm run db:roles` los
   provisiona de forma idempotente; `pnpm run db:check-rls` verifica la cobertura desde el CLI, y
   el arranque (`PrismaService.onModuleInit`) comprueba todas las tablas con `organization_id`
   (RLS + FORCE + al menos una política) además de rechazar superusuario, `BYPASSRLS` y propiedad.
7. **Variables.** `MIGRATE_DATABASE_URL` para migraciones y seeds; `DATABASE_URL` para el rol de
   runtime. `REQUIRE_RLS=true` obliga a que el arranque falle si falta una política; en desarrollo
   solo avisa.

## Tablas globales sin RLS (justificado)

`users`, `sessions`, `organizations`, `permissions`: la identidad y la pertenencia se resuelven
antes de tener organización. El acceso a datos de negocio siempre pasa por tablas con RLS. El resto
de tablas globales de plataforma no se seleccionan: los 4 modelos están clasificados en
`check-rls-coverage.ts` y cualquier modelo nuevo sin clasificar rompe la comprobación.

## Consecuencias

- Un servicio que olvide filtrar devuelve solo las filas de su organización, y las escrituras
  cruzadas se rechazan por `WITH CHECK`.
- Los seeds y las migraciones no pueden ejecutarse con el rol de runtime.
- La auditoría (`audit_logs`) necesita una política de lectura propia para `INSERT ... RETURNING` con
  `organization_id` nulo; ya está en la migración.
- Coste: dos conexiones por petición en los flujos Serializable. Se medirá antes de producción.

## Generador y aplicaciones generadas

La protección viaja al proyecto generado sin mantener SQL duplicado:

- La migración de la plataforma es la única fuente. `tooling/cli/src/generation/rls.ts` la divide
  con `splitSqlStatements` en `<base>_rls_context` (esquema `app` y funciones, siempre incluida) y
  `<base>_rls_<módulo>` (políticas de las tablas de ese módulo). Una tabla fuera de la composición
  no deja sentencias huérfanas y una composición nueva añade su migración sin reescribir las
  existentes (ADR 037). Para eso la migración de la plataforma dejó de usar un bloque `DO`: ahora
  hay una sentencia explícita por tabla, filtrable sin interpretar SQL dinámico.
- Los archivos de contexto, la unidad de trabajo, el interceptor y los scripts `db:roles` y
  `db:check-rls` están en `PLATFORM_SHARED_FILES`, así que se copian a cualquier composición.
- `prisma.service.ts` se transforma (`tooling/cli/src/generation/prisma-service.ts`): conserva solo
  los `get` de los modelos del esquema compuesto, porque `PrismaClient["saleLine"]` no existe en un
  proyecto sin ventas y el typecheck fallaba. Sin esa adaptación, RLS hacía inservible la generación.
- `.env.example` genera `DATABASE_URL` con el rol de runtime, `MIGRATE_DATABASE_URL` con el
  propietario, `DB_RUNTIME_USER`/`DB_RUNTIME_PASSWORD` y `REQUIRE_RLS=true`. El `package.json` del
  proyecto expone `db:roles` y `db:check-rls`, el README documenta el orden `db:deploy` → `db:roles`
  → `db:seed` y el CI del proyecto provisiona el rol y verifica la cobertura.
- `docker-compose.prod.yml` construye `DATABASE_URL` con `DB_RUNTIME_USER`/`DB_RUNTIME_PASSWORD`
  y `MIGRATE_DATABASE_URL` con `POSTGRES_USER`/`POSTGRES_PASSWORD`; el contenedor aplica las
  migraciones, provisiona el rol de runtime y solo entonces arranca con el rol sujeto a RLS.

## Pendiente (no incluido)

- Ejecutar el job de CI en GitHub Actions (requiere push) y el E2E por UI en modo RLS.
- Medición del pool con dos conexiones por petición en flujos Serializable.
- Repetir la verificación con la composición `comercio` completa.

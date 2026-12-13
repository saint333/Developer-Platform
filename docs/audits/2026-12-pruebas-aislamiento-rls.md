# Pruebas de aislamiento RLS (AUD-013)

Suite: `apps/api/src/infrastructure/prisma/rls.integration.spec.ts`. Ejecuta contra **PostgreSQL 17
real** con **dos roles distintos**: el propietario (`rlsowner`) prepara datos, y la aplicación usa
`app_runtime` (`NOSUPERUSER`, `NOBYPASSRLS`, sin propiedad de tablas). Sin el rol de runtime estas
pruebas no demuestran nada, por eso la suite falla si `RLS_TEST_DATABASE_URL` no está definida: no
se omite en silencio.

## Resultado ejecutado (2026-12-13)

```text
Tests:       17 passed, 17 total
```

Comando exacto:

```bash
cd apps/api
TEST_DATABASE_URL="postgresql://rlsowner:...@localhost:55433/rls_dev" \
RLS_TEST_DATABASE_URL="postgresql://app_runtime:...@localhost:55433/rls_dev" \
JWT_SECRET="rls-local-secret-with-more-than-32-chars" \
node --experimental-vm-modules node_modules/jest/bin/jest.js \
  --config jest.integration.config.js --runInBand src/infrastructure/prisma/rls.integration.spec.ts
```

Regresión completa del mismo día (`pnpm run test:integration`): **13 suites, 94 pruebas en verde**,
que incluyen las 77 anteriores más estas 17.

## Qué cubre cada prueba

### Lecturas

1. Una consulta **sin filtro de organización** (`prisma.product.findMany()` sin `where`) solo devuelve
   las filas del contexto: la política hace el filtrado, no el servicio.
2. El contexto B ve los datos de B y nunca los de A, y viceversa.
3. Buscar por `id` un registro de otra organización devuelve `null`, no un 404 fabricado por el
   servicio.
4. Sin contexto (`organizationId` nulo) no se ve ninguna fila tenant-scoped.
5. Un contexto con un `organizationId` inexistente no ve filas.
6. Las relaciones indirectas (`product_variants`) quedan aisladas igual que la tabla padre.
7. Consultar un modelo con RLS **fuera** de la unidad de trabajo lanza
   `MissingTenantContextError` en lugar de devolver cero filas.

### Escrituras

8. Crear en la organización del contexto funciona.
9. Crear una fila con `organization_id` de otra organización se rechaza (`WITH CHECK`).
10. Actualizar y borrar registros de otra organización no afecta a ninguna fila.
11. Insertar un hijo cuyo padre pertenece a otra organización se rechaza por la clave foránea
    compuesta.

### Transacciones, pool y concurrencia

12. Una conexión reutilizada por el pool **no** conserva el contexto anterior: tras una petición de
    A, una consulta de B sin contexto no ve A.
13. Transacciones concurrentes de A y B no mezclan resultados.
14. Un error dentro de la unidad revierte la operación y no deja contexto residual.
15. Las operaciones Serializable (`runSerializable`, usadas por inventario, ventas y compras)
    conservan el contexto al abrir su propia transacción.

### Privilegios y políticas

16. El rol de runtime no es superusuario, no tiene `BYPASSRLS` y no es propietario de ninguna tabla.
17. Todas las tablas protegidas tienen `ENABLE` y `FORCE ROW LEVEL SECURITY` con al menos una
    política que usa `app.current_org()` o `app.current_user()`.

## Evidencia HTTP (mismo día, API real con `REQUIRE_RLS=true`)

- Login con el rol de runtime, producto creado en la organización A: no aparece en la organización B
  (`/products` con `X-Organization-Id` de B devuelve la lista vacía).
- Movimiento de inventario `IN` de 10 unidades: stock resultante 10.
- Venta con 3 unidades confirmada: stock resultante 7. Confirma que el camino Serializable de ventas
  (que abre su propia transacción y descuenta stock) funciona con las políticas activas.
- `audit_logs` registró los eventos: el `INSERT ... RETURNING` necesitó una política de lectura
  propia, corregida y cubierta por la prueba 17.

## Aplicaciones generadas (2026-12-13)

La misma protección se comprobó en un proyecto real generado con `--modules=core,products`:
21 migraciones aplicadas, `db:roles` con 7/7 tablas protegidas y `db:check-rls` con 13 modelos y 9
tablas. En la base de ese proyecto, con el rol de runtime: sin contexto 0 filas, organización A 1
fila, organización B 0 filas e `INSERT` cruzado rechazado por la política. El API generado arranca
con `REQUIRE_RLS=true`, autentica y sirve consultas.

## Lo que estas pruebas no cubren
- La interfaz web: no hay E2E por UI en modo RLS en esta entrega.
- Rendimiento del pool con el doble de conexiones por petición en flujos Serializable.
- PostgreSQL distinto de 17 y modos `single`/`multi` combinados con RLS (solo se ha probado `multi`).
- La composición `comercio` completa en un proyecto generado.
- El `upgrade` de un proyecto ya generado con una versión anterior del CLI: no traslada estas
  migraciones.

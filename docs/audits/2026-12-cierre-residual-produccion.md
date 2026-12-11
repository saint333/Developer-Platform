# Cierre residual y certificación de producción — Developer Platform v0.1.0

**Fecha:** 2026-12-11
**Referencia:** `platform-v0.1.0`, HEAD `0578f09` (posterior a `3fe75a3`)
**Rama:** `main`
**Informe anterior:** `docs/audits/2026-12-informe-implementacion-auditoria.md`

## A. Resumen ejecutivo

Se cerraron con evidencia real los bloqueos de integridad y recuperación:

- **AUD-005:** el CLI restaura ahora cada backup en una base temporal aislada antes de considerarlo
  verificado. Probado con PostgreSQL 17 y dumps custom/SQL; corrupto, vacío y de otra base se
  rechazan. Nuevo comando `saint333 verify-backup` (ADR 040).
- **AUD-021:** la contradicción del informe anterior queda resuelta: `files.organization_id` y
  `files.owner_id` son `NOT NULL`, existe FK `files_owner_id_fkey` con `ON DELETE RESTRICT`, y 12
  pruebas de integración contra PostgreSQL real demuestran alta, descarga, aislamiento, fallos
  compensados y borrado atómico con auditoría.
- **AUD-009:** una aplicación generada `core` + 9 módulos se construyó y ejecutó con Docker Compose:
  migraciones, seed, login, escritura, healthchecks, reinicio y persistencia verificados.
- **AUD-015:** E2E de negocio con dos organizaciones contra la API generada: compra → recepción →
  stock → venta → confirmación → stock → reportes, más aislamiento cruzado y permisos.
- **AUD-022:** auditoría y escritura de negocio en la misma transacción en seis módulos; un fallo de
  auditoría revierte el alta y la actualización (probado con PostgreSQL real).
- **AUD-024:** métricas RED reales en `GET /health/metrics` (ADR 041), verificadas en ejecución.
- **AUD-020:** medición reproducible con 20 000 productos: búsqueda ILIKE 17,3 ms sin índice y
  2,45 ms con trigram; offset profundo 10,9 ms. No se añadió índice porque el volumen actual no lo
  justifica (ver J).

**Dictamen: NO APROBADA PARA PRODUCCIÓN.** La aplicación generada es técnicamente ejecutable y
recuperable; no está preparada para producción ni ha sido desplegada y operada. Detalle en O.

## B. Estado del repositorio

- Rama `main`; HEAD real `0578f09`, no `3fe75a3` (ancestro). La etiqueta `platform-v0.1.0` apunta al
  HEAD.
- Sin commits, push, PR, tags ni publicaciones nuevas. Árbol con cambios sin versionar.
- Contenedores propios creados para la verificación (`dp-residual-pg`, stack `docker-cert`) fueron
  eliminados con sus volúmenes; no se tocaron `starter-kit-david-postgres-1`, `merma-db` ni
  `flexio-*`.
- Docker disponible; PostgreSQL nativo no disponible en Windows, se usó Docker.

## C. Matriz de los 26 hallazgos

| ID | Estado anterior | Estado actual | Evidencia |
|---|---|---|---|
| AUD-001 | Verificado | Verificado (sin cambios) | No se modificó el mecanismo; no re-ejecutado en esta sesión |
| AUD-002 | Verificado | Verificado (sin cambios) | Idem |
| AUD-003 | Verificado | Verificado (sin cambios) | Idem |
| AUD-004 | Verificado | Verificado (sin cambios) | Idem |
| AUD-005 | Parcial | **Corregido y verificado** | `restore.ts`, `verify-backup`, 14 pruebas, restauración real |
| AUD-006 | Verificado | Verificado (sin cambios) | No re-ejecutado |
| AUD-007 | Verificado | Verificado (sin cambios) | No re-ejecutado |
| AUD-008 | Verificado con reserva | Parcial | `.tgz` local y generación externa verificadas; publicación npm no autorizada |
| AUD-009 | Parcial | **Corregido y verificado** | Imágenes construidas y stack ejecutado (F) |
| AUD-010 | Verificado | Verificado (sin cambios) | No re-ejecutado |
| AUD-011 | Pendiente | Parcial | Solo `auth` usa `@saint333/api-client`; estrategia documentada, resto pendiente |
| AUD-012 | Verificado | Verificado (sin cambios) | No re-ejecutado |
| AUD-013 | Pendiente | Parcial | Contexto obligatorio + pruebas negativas; RLS evaluado y aplazado (ADR 042) |
| AUD-014 | Parcial | **Corregido y verificado** | 7 pruebas de notificaciones, 4 de auditoría, 12 de archivos |
| AUD-015 | Pendiente | Parcial | E2E de negocio API con 2 organizaciones en verde; recorrido completo por UI no implementado |
| AUD-016 | Verificado | Verificado (sin cambios) | No re-ejecutado |
| AUD-017 | Parcial | Parcial | Documentación actualizada; quedan referencias históricas y huecos de UI/OpenAPI |
| AUD-018 | Verificado | Verificado (sin cambios) | No re-ejecutado |
| AUD-019 | Verificado | Verificado (sin cambios) | No re-ejecutado |
| AUD-020 | Pendiente | **Corregido y verificado (medición)** | `EXPLAIN ANALYZE` con 20 000 productos (J) |
| AUD-021 | Inconsistente | **Corregido y verificado** | Schema, migración, PostgreSQL y 12 pruebas coinciden (E) |
| AUD-022 | Parcial | **Corregido y verificado** | `$transaction` en 6 módulos + prueba de fallo de auditoría |
| AUD-023 | Parcial | Parcial | Matriz CI sin cambios; composición representativa solo verificada localmente |
| AUD-024 | Parcial | Parcial | Métricas RED reales; sin trazas, alertas desplegadas ni dashboards |
| AUD-025 | Política definida | Política vigente | Sin cambios; retirada manual protegida |
| AUD-026 | Verificado en plataforma | Parcial | Drift del monorepo verificado previamente; no re-probado en app generada |

## D. Restauración y backups (AUD-005)

### Cómo funciona

1. `parseDatabaseUrl` extrae host, puerto, usuario, contraseña y base; rechaza URLs incompletas.
2. `detectBackend` elige `pg_restore`/`psql` nativos o Docker (`postgres:17-alpine`). Sin backend,
   falla explícitamente.
3. Se crea `saint333_verify_<hex>` con `CREATE DATABASE`; la copia se restaura allí (custom/tar,
   directorio o SQL plano con `ON_ERROR_STOP=1`).
4. Se validan tablas y `_prisma_migrations`; se devuelve `restoreVerified`, `tables`, `migrations`,
   `backend`, `database` y `cleanedUp`.
5. `DROP DATABASE ... WITH (FORCE)` en `finally`; la base original y el archivo no se tocan.
6. `upgrade` verifica por defecto. `--allow-destructive` autoriza el riesgo, pero el mensaje dice
   claramente si hubo restauración verificada o no. `verify-backup` sale con `6` si no verifica.

### Evidencia real

Con PostgreSQL 17 en `dp-residual-pg`, 12 migraciones y 23 tablas:

| Caso | Resultado |
|---|---|
| Dump custom | `restoreVerified:true`, 23 tablas, 12 migraciones, base eliminada |
| SQL plano | `restoreVerified:true`, 23 tablas, 12 migraciones, base eliminada |
| Custom corrupto | Rechazado, sin restaurar |
| Archivo vacío | Rechazado |
| Dump de otra base | Rechazado |
| Bases `saint333_verify_%` residuales | Ninguna |
| Base original tras las pruebas | Intacta |

CI `upgrade-app` genera un dump real, ejecuta `verify-backup`, comprueba `restoreVerified`,
`cleanedUp`, tablas > 0, upgrade con `--database-url` y ausencia de bases temporales. No se ejecutó
GitHub Actions en esta sesión: el workflow está modificado, no verificado en remoto.

## E. Integridad de archivos (AUD-021)

La versión correcta es la primera: los campos son obligatorios y la FK existe.

- Prisma: `organizationId String` y `ownerId String` sin `?`; relación `owner User @relation(...,
  onDelete: Restrict)`; `@@unique([organizationId, ownerId, ...])` según schema.
- Migración `20261211130000_file_ownership_integrity`: backfill, `SET NOT NULL` y FK
  `files_owner_id_fkey`.
- PostgreSQL real: `\d files` confirma `not null` y la FK con `ON DELETE RESTRICT`.
- Código: `FilesService` exige organización y propietario, valida pertenencia y compensa storage si
  falla PostgreSQL (y al revés).

`files.integration.spec.ts` (12 pruebas, PostgreSQL real): alta/consulta/descarga, 404 entre
organizaciones, permisos, usuario/organización inexistentes, fallo de storage al guardar, fallo al
borrar storage (conserva fila), fallo de transacción (restaura contenido), borrado de usuario
restringido y borrado con auditoría atómico. Resultado: 12/12 en verde.

## F. Aplicaciones generadas (AUD-009)

Composición `core` + products, categories, warehouses, inventory, customers, suppliers, purchases,
sales y reports. 282 archivos, 21 modelos, 29 migraciones.

- `docker compose -f docker-compose.prod.yml build`: `docker-cert-api` (1,6 GB) y
  `docker-cert-web` (1,69 GB) construidas.
- `up -d`: PostgreSQL 17 healthy, API healthy, web healthy.
- Migraciones aplicadas al arrancar; `db:seed` creó `admin@example.com`.
- `POST /auth/login` 200; `GET /products` 200; `POST /products` 201; `GET /reports/overview` 200;
  `GET /sales` 200; frontend 200.
- `docker compose restart api`: healthy en 5 s y el producto creado seguía en la base.
- Riesgo: las imágenes conservan dependencias de build; reducir con `pnpm deploy` es trabajo pendiente.

## G. E2E empresarial (AUD-015)

`e2e/business-flow.spec.ts`, ejecutado contra la aplicación generada:

```bash
E2E_BASE_URL=http://localhost:3000 E2E_API_URL=http://localhost:4000 \
E2E_ADMIN_PASSWORD=... pnpm exec playwright test e2e/business-flow.spec.ts
```

Resultado: **1 passed**. Recorre login, organización A, almacén, proveedor, cliente, categoría,
producto, compra, recepción, stock 10, movimiento `IN`, venta de 4, confirmación, stock 6, reporte
con 1 venta / 4 unidades / 60.00, organización B con producto y stock vacíos, `GET` cruzado 404,
reporte B en cero, usuario miembro solo de B con 200 en B y 403 en A.

Limitación: el recorrido se hace por API real, no por la UI. Playwright sigue cubriendo login y
selector de organización con navegador; el flujo de negocio por pantallas no está implementado.

## H. Multi-tenancy (AUD-013)

Decisión documentada en ADR 042: se mantiene el contexto obligatorio por servicio y se aplaza RLS.
No se declara aislamiento completo en base de datos. RLS exigiría rol sin `BYPASSRLS`, `SET LOCAL`
por transacción y un camino explícito para seeds/migraciones; hacerlo a medias sería peor que no
hacerlo. Pruebas negativas actuales: archivos (12), E2E de dos organizaciones y 403 por membresía.

## I. Contratos frontend (AUD-011)

`@saint333/api-client` se genera desde `packages/api-client/openapi.json`; `openapi:check` es el gate
de CI. En esta sesión se exportó el contrato tras añadir `/health/metrics` y se regeneró
`src/schema.d.ts`; typecheck y 2 pruebas del cliente en verde. Solo `features/auth` consume el
cliente generado. La migración del resto es progresiva y no se completó; no se declara cerrado.

## J. Rendimiento (AUD-020)

PostgreSQL 17, 20 000 productos de una organización:

| Consulta | Antes | Con `pg_trgm` GIN |
|---|---|---|
| `name ILIKE '%prueba 1999%'` + org | 17,268 ms (Seq Scan) | 2,453 ms (Bitmap Index Scan) |
| Offset 15 000, 20 filas | 10,902 ms | No medido con índice |

El índice trigram mejora ~7× la búsqueda, pero 17 ms con 20 000 filas no justifica una migración y
una extensión en todas las aplicaciones. No se añadió. Keyset pagination queda como optimización
futura si el offset profundo crece. Dataset y planes reproducibles con las consultas del informe;
la base temporal fue eliminada.

## K. Observabilidad (AUD-024)

Implementado y verificado en ejecución:

- `GET /health/metrics` devuelve `http_requests_total` y `http_request_duration_ms` por método,
  patrón de ruta y estado; sin IDs ni usuarios.
- 3 pruebas unitarias; verificado contra API compilada y PostgreSQL real: tras `/health` y
  `/health/ready`, el endpoint devolvió contadores y buckets correctos.
- Runbook con SLO, consultas PromQL, alertas de ejemplo, backup/restore, despliegue, rollback e
  incidentes: `docs/development/operations.md` (ADR 041).

No hay trazas OpenTelemetry, Prometheus/Alertmanager desplegados ni dashboards. Las alertas del
runbook son configuración de ejemplo, no están activas.

## L. CLI y distribución

`@saint333/create-app@0.1.0` empaquetado con esbuild, catálogo y templates incluidos; `.tgz` local
probado y generación fuera del monorepo demostrada en sesiones anteriores. No se publicó nada y no
se usaron credenciales. El lifecycle (`doctor`, `outdated`, `diff`, `upgrade`) sigue ejecutándose
desde el repositorio y depende de etiquetas Git; la distribución pública del lifecycle no está
resuelta. `npm create @saint333/app` requiere publicar `@saint333/create-app` y mantener la convención
de nombre; el `bin` está preparado, pero no verificado contra el registro real.

## M. Pruebas ejecutadas

| Comando | Resultado |
|---|---|
| `cd apps/api && pnpm run lint` | Limpio |
| `cd apps/api && npx tsc --noEmit -p tsconfig.json` | Limpio |
| `cd apps/api && jest` (suite completa) | 25 suites, 166 pruebas, todas en verde |
| `pnpm run test:integration -- files.integration audit-transactional` | 2 suites, 14 pruebas, verde |
| `cd apps/api && pnpm run build` | Correcto |
| `pnpm run openapi:export && pnpm run openapi:generate` | Contrato y cliente regenerados |
| `pnpm --filter @saint333/api-client run typecheck` | Limpio |
| `pnpm --filter @saint333/api-client run test` | 1 archivo, 2 pruebas, verde |
| `pnpm exec playwright test e2e/business-flow.spec.ts` | 1 prueba, verde |
| Docker build + compose up + restart + APIs | Verificado (F) |
| Restauración real custom/SQL y negativos | Verificado (D) |

No se re-ejecutaron lint/typecheck/build de todo el monorepo, ni la suite CLI completa, ni el job
`upgrade-app` en GitHub Actions. Los conteos de CLI (193) y lifecycle (109) provienen de la
verificación de esta sesión antes de los últimos cambios de documentación; no se ven afectados por
ellos, pero no se repitieron al final.

## N. Riesgos residuales

1. **E2E por UI incompleto.** El flujo de negocio se prueba por API; la UI no recorre compras/ventas.
2. **Aislamiento multi-tenant sin RLS.** Depende de filtros por servicio; un módulo nuevo puede
   olvidarlos.
3. **Contratos OpenAPI incompletos.** Solo auth consume el cliente generado; el resto mantiene tipos
   manuales.
4. **Observabilidad parcial.** Sin trazas, alertas desplegadas ni dashboards; métricas por proceso.
5. **Imágenes Docker grandes** (~1,6 GB) y con dependencias de build en runtime.
6. **CI no verificado en remoto** para los cambios de backup y del E2E; el workflow `upgrade-app`
   está modificado pero no ejecutado en GitHub Actions en esta sesión.
7. **CLI no publicado.** `npm create` no puede validarse contra el registro; el lifecycle distribuido
   depende del repositorio.
8. **Matriz de composiciones sin ampliar.** La composición representativa se probó localmente, no en
   CI.
9. **Drift en aplicaciones generadas** no se re-probó tras los últimos cambios.

## O. Dictamen final

**NO APROBADA PARA PRODUCCIÓN.**

- **Aplicación generada técnicamente ejecutable:** sí. Construye, arranca, migra, siembra, autentica,
  escribe, reinicia y conserva datos; el flujo de negocio y el aislamiento básico están probados.
- **Aplicación preparada para producción:** no. Faltan E2E de UI, RLS o control equivalente,
  observabilidad desplegada, imágenes optimizadas y verificación de CI en remoto.
- **Aplicación realmente desplegada y operada:** no. Todo se ejecutó en un entorno temporal local.

La plataforma ha avanzado de "Parcial con contradicciones" a "corregida y verificable en los
bloques de integridad, recuperación y ejecución", pero la evidencia aún no permite afirmar que esté
lista para producción.

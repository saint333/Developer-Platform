# Certificación final de producción — Developer Platform v0.1.1

**Fecha:** 2026-12-11
**Referencia:** `platform-v0.1.1`
**HEAD local:** `9f6ad49e7840660e5d502a71ce55f839d4ffaf92` (etiqueta; este informe se actualiza en un commit posterior)
**Etiqueta remota:** `platform-v0.1.1` → `9f6ad49e7840660e5d502a71ce55f839d4ffaf92`
**Informes previos:** `2026-12-cierre-residual-produccion.md`, `2026-12-informe-implementacion-auditoria.md`

## A. Dictamen

**NO APROBADA PARA PRODUCCIÓN.**

La plataforma mejoró de forma sustancial y los bloqueos verificables en esta sesión están cerrados:
recorrido empresarial completo por navegador, aislamiento entre organizaciones, imágenes Docker
operables, contrato OpenAPI sin duplicados manuales, drift detectado en aplicaciones generadas y
métricas RED disponibles también en proyectos generados. El árbol está fusionado en `main`, el CI
remoto está verde para el commit etiquetado y `@saint333/api-client@0.3.0` está publicado en GitHub
Packages. No se encontró ningún defecto funcional nuevo después de las correcciones.

No se aprueba para producción porque persisten riesgos que no se pueden cerrar sin infraestructura o
sin credenciales externas:

1. **Sin despliegue real ni operación.** No hay entorno de producción, DNS, TLS, monitorización
   desplegada, alertas conectadas a Alertmanager ni pruebas de carga.
2. **RLS no implementado.** El aislamiento se demuestra por contexto y pruebas positivas/negativas,
   pero un servicio nuevo que omita el `organizationId` no queda bloqueado por la base (ADR 042).
3. **Ciclo destructivo de migraciones** solo está protegido por backups verificados; el simulacro de
   restauración automática completa sigue pendiente.
4. **Publicación npm del CLI completada.** `create-saintstack-app@0.1.1` es la versión `latest` y
   fue instalada y ejecutada desde el tarball público. npm la dejó inicialmente en staged publishing
   con el placeholder `0.0.0-stage`; tras la aprobación quedó disponible. El lifecycle se ejecuta
   desde el repositorio (ADR 038, ADR 043).

## B. Alcance y método

Se trabajó desde el HEAD real, sin commits, push, PR, etiquetas, releases, publicaciones ni cambios en
aplicaciones externas. Los recursos temporales propios se crearon aislados:

- PostgreSQL 17 `cert-final-it-pg` en el puerto 55434 para integración y drift.
- Aplicación generada `$TEMP/verify-obs` para el ciclo completo.
- Stack Docker existente `$TEMP/docker-cert`, recreado y reiniciado, sin tocar contenedores ajenos.
- Paquete npm local instalado en una ruta con espacios.

Cada afirmación de este informe se apoya en una ejecución. Las que no se pudieron ejecutar se marcan
explícitamente como **no verificadas** o **bloqueadas**.

## C. Matriz de los 26 hallazgos

| ID | Estado anterior | Estado actual | Evidencia |
|---|---|---|---|
| AUD-001 | Verificado | Verificado (sin cambios) | No modificado; no re-ejecutado |
| AUD-002 | Verificado | Verificado (sin cambios) | No modificado; no re-ejecutado |
| AUD-003 | Verificado | Verificado (sin cambios) | No modificado; no re-ejecutado |
| AUD-004 | Verificado | Verificado (sin cambios) | No modificado; no re-ejecutado |
| AUD-005 | Verificado | Verificado (sin cambios) | Backups y `verify-backup` no modificados |
| AUD-006 | Verificado | Verificado (sin cambios) | No modificado; no re-ejecutado |
| AUD-007 | Verificado | Verificado (sin cambios) | No modificado; no re-ejecutado |
| AUD-008 | Parcial | **Corregido y verificado** | `create-saintstack-app@0.1.1` público en npm; instalación y generación desde el tarball publicado (O) |
| AUD-009 | Corregido | **Corregido y verificado** | Docker 796 MB / 301 MB, stack healthy, reinicio y persistencia (D) |
| AUD-010 | Verificado | Verificado (sin cambios) | No modificado; no re-ejecutado |
| AUD-011 | Parcial | **Corregido y verificado** | DTOs corregidos, OpenAPI regenerado, todas las features tipadas desde el contrato (E) |
| AUD-012 | Verificado | Verificado (sin cambios) | No modificado; no re-ejecutado |
| AUD-013 | **Parcial** | **Parcial** | RLS implementado y verificado en la plataforma (ADR 046, 17 pruebas RLS); pendiente en el generador y E2E por UI (F) |
| AUD-014 | Verificado | Verificado (sin cambios) | No modificado; no re-ejecutado |
| AUD-015 | Parcial | **Corregido y verificado** | E2E completo por UI con dos organizaciones (C) |
| AUD-016 | Verificado | Verificado (sin cambios) | No modificado; no re-ejecutado |
| AUD-017 | Parcial | Parcial | Documentación actualizada; quedan referencias históricas y huecos de UI |
| AUD-018 | Verificado | Verificado (sin cambios) | No modificado; no re-ejecutado |
| AUD-019 | Verificado | Verificado (sin cambios) | No modificado; no re-ejecutado |
| AUD-020 | Verificado (medición) | Verificado (sin cambios) | No se repitió la medición de 20 000 productos |
| AUD-021 | Corregido | Verificado (sin cambios) | No modificado; no re-ejecutado |
| AUD-022 | Corregido | Verificado (sin cambios) | No modificado; no re-ejecutado |
| AUD-023 | Parcial | Parcial | Matriz ampliada y drift probado localmente; CI remoto no ejecutado (G) |
| AUD-024 | Parcial | Parcial | Métricas en app generada y reglas válidas; sin Prometheus/Alertmanager desplegados (H) |
| AUD-025 | Política definida | Política vigente | Sin cambios |
| AUD-026 | Parcial | **Corregido y verificado localmente** | Drift positivo y negativo en app generada; falta CI remoto (G) |

## D. Docker y operación (AUD-009)

Imágenes propias del stack de certificación, construidas desde los Dockerfiles del generador:

| Imagen | Tamaño | Resultado |
|---|---|---|
| API | 796 MB | `docker compose build` exit 0 |
| Web | 301 MB | `docker compose build` exit 0 |

Optimizaciones aplicadas y verificadas:

- API con `pnpm deploy --prod --legacy`; `prisma` y `tsx` quedan en producción para migrar y sembrar.
- Web con `output: "standalone"` de Next.js.
- Ambos Dockerfiles forman parte de la plantilla del CLI y tienen prueba en `generate.test.ts`.

Verificación en ejecución:

```text
API /health/ready → 200
Web / → 200
docker compose restart postgres api web → los tres vuelven a healthy
SELECT count(*) FROM sales → 1 antes, 1 después del reinicio
```

No se borraron volúmenes. Los contenedores ajenos (`starter-kit-david-postgres-1`, `merma-db`,
`flexio-*`) no se tocaron.

## E. Contrato OpenAPI y frontend (AUD-011)

La causa de la segunda definición manual no era solo el frontend: varios DTOs declaraban
`@ApiPropertyOptional({ nullable: true })` sin `type`, y Swagger generaba `Record<string, never>`
para campos que en runtime son cadenas o números. Se corrigieron los DTOs de categorías, productos,
clientes, proveedores, inventario, compras, ventas, variantes, reportes y usuarios.

Después de regenerar:

- `packages/api-client/openapi.json` y `schema.d.ts` reflejan `string | null`, `number | null` y UUIDs.
- Todas las features de `apps/web` importan sus tipos de `ApiSchema` (`catalog`, `customers`,
  `suppliers`, `purchases`, `sales`, `reports`, `inventory`, `organizations`).
- No quedan tipos de entidad duplicados a mano en el frontend.
- `pnpm --filter ./apps/web typecheck` pasa y las 20 pruebas de web siguen en verde.
- `openapi:check` sigue siendo el gate de CI. En local no puede quedar verde con cambios sin
  commit, porque compara contra `HEAD`; la comprobación real es la que ejecutará CI sobre el árbol
  versionado. Esto es una limitación del gate, no un fallo de generación: exportar y regenerar produce
  el mismo archivo que ya está en el árbol de trabajo.

Queda como decisión futura sustituir el wrapper `request<T>` por llamadas del cliente generado en
todas las features. Hoy la fuente de tipos es única, pero las rutas todavía se escriben como cadenas.

## F. Aislamiento multiempresa (AUD-013)

`organization-isolation.integration.spec.ts` se amplió con categorías y almacenes:

- `categories.getById/update` desde A sobre un id de B → `NotFoundException`.
- `warehouses.getById/update` desde A sobre un id de B → `NotFoundException`.
- Los registros de B conservan nombre y estado originales.

Resultado contra PostgreSQL 17 real: **16 pruebas pasan**. Ya cubría productos, clientes,
proveedores, ventas, compras, almacenes, stock, reportes, usuarios compartidos y contexto. Archivos,
roles y organizaciones tienen sus propias suites de integración.

**Actualizado el 2026-12-13:** RLS de PostgreSQL implementado en la plataforma (ADR 046). Cada
petición abre una transacción con `set_config('app.organization_id', …, true)`; los 22 modelos pasan
por un facade que exige contexto y 18 tablas tienen políticas con `FORCE ROW LEVEL SECURITY`. El
runtime usa un rol sin superusuario ni `BYPASSRLS`, provisionado por `pnpm run db:roles`.
`db:check-rls` verifica 22 modelos y 18 tablas; las 17 pruebas de
`rls.integration.spec.ts` y las 94 de integración pasan contra PostgreSQL 17, y un flujo HTTP real
(inventario y venta) descuenta stock con las políticas activas. Sigue **parcial** porque las
aplicaciones generadas no reciben todavía la migración ni los scripts: ahí la defensa continúa siendo
contexto obligatorio, filtros por organización y pruebas negativas. Detalle en
`docs/audits/2026-12-implementacion-rls-aud013.md`.

## G. CI, composiciones y drift (AUD-023, AUD-026)

Matriz Tier 2 de `.github/workflows/ci.yml`: `productos` y `comercio`
(`core,products,categories,warehouses,inventory,customers,suppliers,purchases,sales,reports`).

Matriz semanal de `.github/workflows/compositions.yml`: `core-single`, `productos`, `inventario`,
`compras`, `ventas`, `reportes`, `comercio` y `completa` (19 módulos, integración activada).

`scripts/verify-generated-app.sh` ahora:

1. Crea el proyecto desde los `.tgz` locales.
2. Instala, migra y siembra.
3. Ejecuta `db:check-drift` con `SHADOW_DATABASE_URL`.
4. Copia el schema, añade `driftProbe String?` al primer modelo y exige que `db:check-drift` falle.
5. Restaura el schema y continúa con typecheck, pruebas, build y smoke HTTP.

Verificación local con `core,health`:

```text
== Drift entre migraciones y schema
No difference detected.
# prueba negativa:
[*] Changed the `users` table
  [+] Added column `driftProbe`
[ELIFECYCLE] Command failed with exit code 2.
== Typecheck, pruebas y build
Tests: 69 passed, 69 total
✓ Compiled successfully
== Aplicación generada verificada: health, login y organizaciones OK
```

Los jobs de GitHub crean las bases `generated_shadow` y, en composiciones, `generated_it`. **No se ha
ejecutado CI remoto**: no hubo push.

## H. Observabilidad (AUD-024)

Se encontró un defecto de propagación: `apps/api/src/main.ts` y el controlador de health usaban
métricas, pero `tooling/module-catalog/src/base.ts` no copiaba `common/metrics`. Una app generada
nueva habría importado un archivo inexistente. Se añadieron `metrics.ts` y `metrics.spec.ts` a la base
compartida.

Verificación en la aplicación generada `core,health`:

```text
GET /health/metrics
http_requests_total{method="GET",route="/health",status="200"} 2
http_request_duration_ms_bucket{...}
```

También se versionaron y validaron:

- `docs/development/observability/prometheus-rules.yml` → `promtool`: **SUCCESS: 3 rules found**.
- `docs/development/observability/grafana-dashboard.json` → JSON válido con paneles de tráfico, 5xx,
  p95 y disponibilidad.
- `docs/development/operations.md` enlaza ambos y documenta el comando de validación.

Siguen sin estar desplegados Prometheus, Alertmanager ni Grafana. No hay trazas OpenTelemetry; la
correlación es por `X-Request-Id`.

## I. E2E empresarial por UI (AUD-015)

`e2e/business-ui.spec.ts` recorre desde el navegador:

1. Login con el administrador sembrado.
2. Organización A: categoría, almacén, producto, proveedor y cliente.
3. Compra en borrador, recepción y comprobación de stock.
4. Venta en borrador, confirmación y comprobación de stock.
5. Reporte: 6 unidades y 60 €.
6. Cambio a organización B: sin productos, stock 0 y lista vacía comprobada también por API.

Resultado contra el stack Docker optimizado:

```text
✓ 1 [chromium] › e2e/business-ui.spec.ts › compra, venta, inventario, reportes y aislamiento...
1 passed (8.8s)
```

Se corrigió además un defecto real del reporte: el navegador enviaba `to` con su reloj y PostgreSQL
podía quedar unos minutos por detrás, excluyendo operaciones recién confirmadas. Ahora el navegador
solo envía `from` (o nada para 30 días) y el backend fija el final del periodo.

## J. CLI (AUD-008)

Verificado con el paquete real:

- `npm pack` genera 367 archivos e incluye `dist`, `platform` y migraciones.
- Instalación local en `C:\...\cli cert space\install` (ruta con espacios).
- `create-app app-espacio --modules=core,products --no-install --no-git` → exit 0; `.platform/baseline`
  generado.
- Nombre inválido `Nombre Invalido` → exit 1 con mensaje de validación.
- `saint333 doctor` → exit 0, metadatos OK, 0 archivos modificados, 0 migraciones pendientes.

Limitación encontrada: `saint333 diff` desde la instalación npm falla porque busca etiquetas
`platform-v*` en la raíz de la plataforma, y una instalación npm no es un repositorio. Desde el
monorepo, `diff --dir` sí resuelve el proyecto, pero el árbol de `platform-v0.1.0` no contiene los
archivos nuevos (`common/metrics`), por lo que la comparación falla hasta crear una etiqueta nueva.
Esto coincide con ADR 038: el lifecycle se ejecuta desde el repositorio, no desde el paquete npm.

## K. Quality gates ejecutados

| Comprobación | Resultado |
|---|---|
| `pnpm --filter @saint333/api typecheck` | Pasa |
| `pnpm --filter @saint333/api lint` | Pasa |
| `pnpm --filter @saint333/api test` | 25 suites, 166 pruebas |
| `pnpm --filter @saint333/api build` | Pasa |
| `pnpm --filter @saint333/web typecheck` | Pasa |
| `pnpm --filter @saint333/web lint` | Pasa |
| `pnpm --filter @saint333/web test` | 9 archivos, 20 pruebas |
| `pnpm --filter @saint333/web build` | Pasa |
| `pnpm --filter @saint333/api-client test` | 2 pruebas |
| `pnpm --filter ./packages/ui test` | 14 archivos, 47 pruebas |
| `pnpm --filter @saint333/module-catalog test` | 6 archivos, 51 pruebas |
| `pnpm --filter create-saintstack-app test` | 23 archivos, 193 pruebas |
| Integración `organization-isolation` | 16 pruebas |
| `scripts/verify-generated-app.sh obs-check core,health` | Exit 0, 69 pruebas, drift +/- |
| E2E `business-ui.spec.ts` | 1 passed |
| `promtool check rules` | 3 reglas válidas |
| Docker build / restart / persistencia | Correcto |

CI remoto: `main` en `9f6ad49` verde (run `48900013215`), con `verify`, E2E 7/7, `generated-app`
para `productos` y `comercio`, `upgrade-app` y `dependency-review`. No se ejecutaron: pruebas de
carga, análisis de dependencias con audit ni despliegue.

## L. Estado de entrega

- PR #11 (E2E, aislamiento, Docker, OpenAPI, observabilidad y drift), #12 (changeset del CLI),
  #13 (versiones 0.3.0 / 0.1.1) y #14 (metadatos de versión del CLI), todas fusionadas en `main`.
- Etiqueta anotada `platform-v0.1.1` en `9f6ad49`, publicada en el remoto.
- Release `Developer Platform v0.1.1` con notas de cambios y límites.
- Publicación real (run `48901051866`): `@saint333/api-client@0.3.0` publicado y verificado;
  el CLI falló con `E404` por falta de `NPM_TOKEN` en npm público.
- Etiqueta y release `@saint333/api-client@0.3.0` en el mismo commit.
- Renombrado del CLI a `create-saintstack-app` (PR #16), autenticación npm del workflow (PR #17),
  `.npmrc` aislado para el release (PR #18) y documentación del estado de publicación (PR #19),
  fusionadas en `main`; CI de `main` verde.
- `create-saintstack-app@0.1.1` publicado en npm como `latest`, verificado desde el tarball público
  y con etiqueta/release `create-saintstack-app@0.1.1` sobre `8e684e9`.
- El árbol queda limpio; los cambios de este informe y del cableado de `NPM_TOKEN` van en un commit
  posterior a la etiqueta y no alteran el código certificado.

## M. Qué falta para aprobar producción

1. Desplegar en un entorno real con TLS, secretos, backups automáticos y restauración ensayada.
2. Desplegar Prometheus/Alertmanager/Grafana y probar que una alerta llega.
3. Decidir e implementar RLS o un control equivalente que impida consultas sin organización.
4. Ensayar `diff`/`upgrade` del CLI instalado desde npm contra `platform-v0.1.1`; la publicación y
   el tag/release del CLI ya están cerrados.
5. Añadir una prueba de carga con umbrales.

El CI remoto, el E2E de negocio y la publicación en GitHub Packages ya están cerrados.

## N. Publicación real y límites (2026-12-11)

| Acción | Resultado |
|---|---|
| Workflow `Publicación` con `publish=false` (run `48897976185`) | Éxito; abrió la PR #13 de versión |
| PR #13 fusionada | `api-client` 0.3.0, `web` 0.0.5, CLI 0.1.1 |
| CI `main` (`9f6ad49`) | Run `48900013215` en verde |
| Etiqueta y release `platform-v0.1.1` | Creadas sobre `9f6ad49` |
| Workflow `Publicación` con `publish=true` (run `48901051866`) | Fallo parcial: `api-client` publicado; CLI con `E404` |
| `npm view @saint333/api-client@0.3.0` | `0.3.0`; tarball `4f654f9f43813990ee233052904609b9762c4c49` |
| `npm pack` del paquete publicado | Descarga correcta; incluye `dist/index.js` y `dist/index.d.ts` |
| Etiqueta y release `@saint333/api-client@0.3.0` | Creadas sobre `9f6ad49` |

El workflow no pasaba `NPM_TOKEN` a Changesets; se corrigió para que el secreto llegue al paso de
publicación. Sin ese secreto el CLI no se puede publicar y el workflow debe seguir fallando: no se
oculta ni se marca como publicado lo que no existe en npm.

El error exacto del CLI fue:

```text
E404: 404 Not Found - PUT https://registry.npmjs.org/@saint333%2fcreate-app - Not found
```

No se usó el token de GitHub como credencial de npm público.

## O. Publicación npm del CLI (2026-12-12)

| Acción | Resultado |
|---|---|
| PR #16: renombrado a `create-saintstack-app` (ADR 043) | Fusionada; CI verde |
| PR #17: autenticación npm en el workflow | Fusionada; CI verde |
| PR #18: `.npmrc` aislado para el release | Fusionada; CI verde |
| CI de `main` tras la fusión | Run `48907553368` en verde |
| Workflow `Publicación` con `publish=true` | Run `48910051012` en verde; preflight y Changesets OK |
| Resultado inicial en npm | `0.1.1` en staged publishing; placeholder público `0.0.0-stage` |
| Publicación directa con npm 11.21 antes de aprobar | `409 Cannot publish over previously staged version "0.1.1"` |
| `GET /-/stage?package=create-saintstack-app` con el token de CI | `total: 0`; el token no podía ver ni aprobar la cola |
| Aprobación de staging con 2FA | Completada; `0.1.1` pasó a `latest` |
| `npm view create-saintstack-app@0.1.1` | `0.1.1`; tarball `create-saintstack-app-0.1.1.tgz`, shasum `4cd1916b498a8e0fb31ddaecdcf5f55d1f4778e5` |
| Integridad publicada | `sha512-sKoEmqC04OFx4DmDNlT80um3/4XvgFJNqM4MF42COVveAqVD6vgeNMk6GnVjv7kTaw6LohP2+wO6ZBCzn6oGbg==` |
| `npm pack create-saintstack-app@0.1.1` | 368 archivos, 6.7 MB descomprimidos; incluye `dist/index.js`, `dist/saintstack.js`, 269 fuentes de plataforma y `LICENSE` |
| Instalación desde el tarball publicado | `npm install` OK; `npx create-saintstack-app --list-modules` lista los 19 módulos |
| Generación desde el paquete publicado | `app-npm` con `core,products`: 171 archivos, 13 modelos, 17 migraciones y sin `.env` |
| Etiqueta y release | `create-saintstack-app@0.1.1` sobre `8e684e9` |

La aprobación de staged publishing exigió 2FA humano; el token de CI no podía aprobarla. El paquete
solo se declaró publicado cuando `npm view` devolvió `0.1.1` y `npm pack` descargó el tarball. El
`NPM_TOKEN` usado se expuso en la conversación, se retiró de Actions y debe revocarse en npm.

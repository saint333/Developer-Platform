# Certificación final de producción — Developer Platform v0.1.0

**Fecha:** 2026-12-11
**Referencia:** `platform-v0.1.0`
**HEAD local:** `1de4360c989f85ae50d3a9d92f4b496c3f8d4639` (posterior a la etiqueta)
**Etiqueta remota:** `platform-v0.1.0` → `0578f09e162de52fe8dfe754cad912bb846f5406`
**Informes previos:** `2026-12-cierre-residual-produccion.md`, `2026-12-informe-implementacion-auditoria.md`

## A. Dictamen

**NO APROBADA PARA PRODUCCIÓN.**

La plataforma mejoró de forma sustancial y los bloqueos verificables en esta sesión están cerrados:
recorrido empresarial completo por navegador, aislamiento entre organizaciones, imágenes Docker
operables, contrato OpenAPI sin duplicados manuales, drift detectado en aplicaciones generadas y
métricas RED disponibles también en proyectos generados. No se encontró ningún defecto funcional
nuevo después de las correcciones.

No se aprueba para producción porque persisten riesgos que no se pueden cerrar sin infraestructura o
sin publicar:

1. **CI remoto no ejecutado.** El commit exacto no se ha subido ni abierto en PR. Los workflows
   nuevos están escritos y se validaron localmente los mismos comandos, pero no hay evidencia de una
   ejecución verde en GitHub Actions para este árbol.
2. **Sin despliegue real ni operación.** No hay entorno de producción, DNS, TLS, monitorización
   desplegada, alertas conectadas a Alertmanager ni pruebas de carga.
3. **RLS no implementado.** El aislamiento se demuestra por contexto y pruebas positivas/negativas,
   pero un servicio nuevo que omita el `organizationId` no queda bloqueado por la base (ADR 042).
4. **Ciclo destructivo de migraciones** solo está protegido por backups verificados; el simulacro de
   restauración automática completa sigue pendiente.
5. **Publicación npm del CLI** no se ha hecho. La instalación desde `.tgz` funciona, pero el lifecycle
   sigue ejecutándose desde el repositorio, como registra ADR 038.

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
| AUD-008 | Parcial | Parcial | Paquete `.tgz` e instalación local verificados; publicación npm no autorizada |
| AUD-009 | Corregido | **Corregido y verificado** | Docker 796 MB / 301 MB, stack healthy, reinicio y persistencia (D) |
| AUD-010 | Verificado | Verificado (sin cambios) | No modificado; no re-ejecutado |
| AUD-011 | Parcial | **Corregido y verificado** | DTOs corregidos, OpenAPI regenerado, todas las features tipadas desde el contrato (E) |
| AUD-012 | Verificado | Verificado (sin cambios) | No modificado; no re-ejecutado |
| AUD-013 | Parcial | Parcial | Contexto + 16 pruebas de aislamiento; RLS aplazado (ADR 042) (F) |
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

No se implementó RLS. El motivo sigue siendo el de ADR 042: un rol propietario omite las políticas y
daría una falsa sensación de aislamiento. La defensa actual es contexto obligatorio, filtros por
organización y pruebas negativas. Un módulo nuevo que olvide el filtro no lo detecta la base.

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
| `pnpm --filter @saint333/create-app test` | 23 archivos, 193 pruebas |
| Integración `organization-isolation` | 16 pruebas |
| `scripts/verify-generated-app.sh obs-check core,health` | Exit 0, 69 pruebas, drift +/- |
| E2E `business-ui.spec.ts` | 1 passed |
| `promtool check rules` | 3 reglas válidas |
| Docker build / restart / persistencia | Correcto |

No se ejecutaron: E2E de Playwright completo de todas las suites, pruebas de carga, análisis de
dependencias con audit, CI remoto ni despliegue.

## L. Cambios sin commit

- `apps/api` DTOs de Swagger y prueba de aislamiento.
- `apps/web` tipos de features, reporte y `next.config.ts`.
- `packages/api-client/openapi.json` y `schema.d.ts`.
- `tooling/module-catalog/src/base.ts`, `tooling/cli/src/generate.test.ts` y Dockerfiles.
- `.github/workflows/ci.yml`, `compositions.yml`, `scripts/verify-generated-app.sh`.
- `e2e/business-ui.spec.ts`, observabilidad y documentación.

No se crearon commits, etiquetas, releases ni publicaciones.

## M. Qué falta para aprobar producción

1. Subir el árbol y ejecutar CI remoto completo, incluidos `upgrade-app`, `generated-app` con las dos
   composiciones y `compositions.yml`.
2. Desplegar en un entorno real con TLS, secretos, backups automáticos y restauración ensayada.
3. Desplegar Prometheus/Alertmanager/Grafana y probar que una alerta llega.
4. Decidir e implementar RLS o un control equivalente que impida consultas sin organización.
5. Publicar los paquetes y el CLI, y ensayar `diff`/`upgrade` contra una etiqueta que contenga el
   árbol actual.
6. Añadir E2E de negocio a CI y una prueba de carga con umbrales.

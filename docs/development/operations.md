# Operación de una aplicación generada

Comandos y umbrales pensados para ejecutarse tal cual. La aplicación generada es independiente:
no necesita el monorepo en runtime.

## Señales disponibles

- Logs JSON con Pino y `X-Request-Id` (aceptado si cumple `[A-Za-z0-9._-]{1,128}`, generado si no).
- `GET /health` (liveness) y `GET /health/ready` (PostgreSQL responde; 503 si no).
- `GET /health/metrics` en formato Prometheus: `http_requests_total` y
  `http_request_duration_ms` por método, patrón de ruta y estado (ADR 041).
- Auditoría de negocio persistida en `audit_logs` por organización.

## SLO iniciales (verificables con las métricas anteriores)

| Servicio | Objetivo | Cálculo |
|---|---|---|
| Disponibilidad API | 99,5 % mensual | `1 - rate(http_requests_total{status=~"5.."}[30d]) / rate(http_requests_total[30d])` |
| Latencia API | p95 < 500 ms | `histogram_quantile(0.95, rate(http_request_duration_ms_bucket[5m]))` |
| Readiness | 100 % de sondas correctas | `up{job="api"}` y `/health/ready` |

Estos SLO no incluyen frontend ni base de datos. No hay backend de trazas: la correlación se hace
con `X-Request-Id` en logs (ADR 041).

## Alertas y dashboard

Reglas versionadas y validadas con `promtool`:
[`observability/prometheus-rules.yml`](observability/prometheus-rules.yml). Dashboard RED listo para
importar: [`observability/grafana-dashboard.json`](observability/grafana-dashboard.json).

```bash
MSYS_NO_PATHCONV=1 docker run --rm --entrypoint promtool \
  -v "$(pwd -W)/docs/development/observability:/rules:ro" \
  prom/prometheus:v3.5.0 check rules /rules/prometheus-rules.yml
# SUCCESS: 3 rules found
```

Las reglas y el dashboard viven en el repositorio, pero no se despliega Prometheus/Alertmanager ni
Grafana: la plataforma expone las métricas y entrega la configuración; el scrape y las notificaciones
son responsabilidad de la infraestructura de cada aplicación.

## Backup y restauración

```bash
# 1. Copia custom de la base de una aplicación generada
pg_dump "$DATABASE_URL" -Fc -f backup.dump

# 2. Verificación real: restaura en una base temporal y la elimina
node tooling/cli/dist/saintstack.js verify-backup --backup backup.dump --database-url "$DATABASE_URL"

# 3. Restauración manual en una base nueva (nunca sobre la original)
createdb restore_check
pg_restore -d postgresql://usuario:clave@host/restore_check --no-owner backup.dump
psql postgresql://usuario:clave@host/restore_check -c "SELECT count(*) FROM _prisma_migrations;"
```

Sin `pg_restore`/`psql` nativos, el CLI usa Docker (`postgres:17-alpine`). Si no hay ninguno de los
dos, la verificación falla y el upgrade destructivo queda bloqueado (ADR 040).

## Despliegue y rollback (Compose de producción)

```bash
docker compose -f docker-compose.prod.yml build
docker compose -f docker-compose.prod.yml up -d
docker compose -f docker-compose.prod.yml ps
curl -fsS http://localhost:4000/health/ready
curl -fsS http://localhost:4000/health/metrics | head
```

- Las migraciones se aplican al arrancar la API (`prisma migrate deploy`); es idempotente.
- Rollback de aplicación: desplegar la imagen anterior con la misma base. Las migraciones no se
  revierten automáticamente; si una migración es destructiva, restaurar el backup verificado.
- Persistencia: el volumen de PostgreSQL es la fuente de verdad; no borrar el volumen al recrear
  contenedores.

## Incidentes

1. Identificar la petición por `X-Request-Id` en los logs.
2. Comprobar `/health/ready` y las métricas de 5xx/latencia.
3. Si la base no responde: revisar el contenedor/servicio de PostgreSQL y las conexiones.
4. Si una migración falló: no reintentar a ciegas; revisar `_prisma_migrations`, restaurar el backup
   verificado en una base nueva y comparar.
5. Registrar el incidente y la causa; añadir una prueba de regresión si fue un defecto de código.

## Credenciales de publicación



Estado conocido y no resuelto (2026-12-12): durante la publicación de `create-saintstack-app@0.1.1` un

token de npm quedó expuesto en la conversación de trabajo. El secreto `NPM_TOKEN` se retiró de

GitHub Actions, pero **no consta la revocación del token en npm**. La revocación solo puede hacerla

el propietario de la cuenta desde npm; no se puede verificar ni ejecutar desde el repositorio.



Riesgo: mientras el token siga activo, quien lo tenga puede publicar versiones de los paquetes bajo

el alcance de la cuenta (incluido el CLI público) y consumir la cuota de la cuenta.



### Verificación y revocación (propietario de la cuenta)



1. Entrar en `https://www.npmjs.com/settings/<usuario>/tokens` y revisar la lista de tokens de

   publicación.

2. Identificar el token usado para `create-saintstack-app@0.1.1`; si no se puede distinguir,

   revocar todos los tokens de publicación y crear uno nuevo con permiso solo sobre el paquete

   necesario.

3. Revocar el token antiguo («Delete»). La revocación es inmediata y no afecta a versiones ya

   publicadas.

4. Registrar la fecha de revocación y el identificador del token nuevo (no el valor) en la auditoría.

5. Sustituir el secreto en GitHub: `Settings → Secrets and variables → Actions → NPM_TOKEN`, con el

   valor nuevo. No escribir el token en archivos del repositorio ni en la descripción de un PR.



### Verificación de que la publicación sigue funcionando



```bash

# Sin exponer la credencial: el workflow se lanza a mano y usa el secreto.

gh workflow run publish.yml

gh run watch

npm view create-saintstack-app version       # debe responder con la versión esperada

```



La publicación sigue siendo manual (`workflow_dispatch`) y usa `NPM_TOKEN` solo para el paso de

`npm publish`; `GITHUB_TOKEN` no se pasa a npm ni el token de npm a GitHub Packages.



### Mientras no se revoque



- No publicar nuevas versiones hasta confirmar la revocación.

- Revisar `npm view <paquete> time` para detectar versiones publicadas que no se originaron aquí.

- Anotar el hallazgo como pendiente en el informe de certificación; no se puede cerrar desde el

  código.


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

# 041 — Métricas RED en proceso, sin dependencias nuevas

## Contexto

La plataforma ya tenía Pino, `X-Request-Id` y healthchecks, pero ningún dato agregado de tráfico,
errores o latencia. AUD-024 seguía Parcial: no se podía construir un dashboard ni un SLO verificable.

## Decisión

- `apps/api/src/common/metrics/metrics.ts` mantiene un registro en memoria con:
  - `http_requests_total{method,route,status}`;
  - `http_request_duration_ms` (histograma con buckets de 5 ms a 10 s, suma y cuenta).
- La etiqueta `route` es el patrón de Express (`/products/:id`), nunca la URL real. Sin usuario,
  organización, IDs ni valores de negocio: cardinalidad acotada y sin datos sensibles.
- Un middleware registrado en `main.ts` observa `res.finish`; las rutas no emparejadas se agrupan
  como `unmatched`.
- `GET /health/metrics` devuelve texto Prometheus (`text/plain; version=0.0.4`).
- El estado es por proceso. Con varias réplicas, cada una expone sus métricas y el scrape agrega.

## Alternativas descartadas

- `prom-client`: válido, pero añade dependencia y no aporta nada que este formato mínimo no cubra.
- OpenTelemetry completo: mayor coste operativo y de dependencias; se pospone hasta que exista un
  backend de trazas real. `X-Request-Id` permite correlacionar logs hoy.
- Etiquetar por URL real: cardinalidad incontrolada y fuga de IDs.

## Consecuencias

- Un reinicio del proceso reinicia los contadores. Los SLO se calculan sobre ventanas de scrape,
  no sobre históricos propios.
- El endpoint es público como `/health`; solo expone agregados. Si se publica la API en Internet,
  el proxy debe restringir `/health/metrics` a la red de monitorización.
- Verificado con la API compilada y PostgreSQL temporal: `/health/metrics` devuelve contadores e
  histograma tras las peticiones a `/health` y `/health/ready`.

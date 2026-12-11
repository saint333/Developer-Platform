import type { NextFunction, Request, Response } from "express";

/**
 * AUD-024: métricas RED en memoria, sin dependencias nuevas.
 * - route usa el patrón de Express (`/products/:id`), nunca la URL real: evita cardinalidad ilimitada.
 * - No se etiqueta por usuario, organización ni valores de negocio.
 * - El estado es por proceso; con varias réplicas cada una expone las suyas.
 */
const DURATION_BUCKETS_MS = [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10_000] as const;

type RequestKey = { method: string; route: string; status: string };

export class MetricsRegistry {
  private readonly requests = new Map<string, number>();
  private readonly buckets = new Map<string, number>();
  private readonly durationSum = new Map<string, number>();
  private readonly durationCount = new Map<string, number>();

  observe(method: string, route: string, status: number, durationMs: number): void {
    const key = `${method.toUpperCase()}|${route}|${String(status)}`;
    this.requests.set(key, (this.requests.get(key) ?? 0) + 1);
    // Solo se incrementa el primer bucket que contiene la duración; render acumula.
    const seriesKey = `${method.toUpperCase()}|${route}`;
    const bucket = DURATION_BUCKETS_MS.find((limit) => durationMs <= limit);
    if (bucket !== undefined) {
      const bucketKey = `${seriesKey}|${String(bucket)}`;
      this.buckets.set(bucketKey, (this.buckets.get(bucketKey) ?? 0) + 1);
    }
    this.durationSum.set(seriesKey, (this.durationSum.get(seriesKey) ?? 0) + durationMs);
    this.durationCount.set(seriesKey, (this.durationCount.get(seriesKey) ?? 0) + 1);
  }

  /** Formato de texto Prometheus. */
  render(): string {
    const lines: string[] = [
      "# HELP http_requests_total Peticiones HTTP por método, ruta y estado.",
      "# TYPE http_requests_total counter",
    ];
    for (const [key, value] of this.requests) {
      const { method, route, status } = parseKey(key);
      lines.push(`http_requests_total{method="${method}",route="${route}",status="${status}"} ${String(value)}`);
    }
    lines.push(
      "# HELP http_request_duration_ms Duración de peticiones HTTP en milisegundos.",
      "# TYPE http_request_duration_ms histogram",
    );
    const series = new Set([...this.durationSum.keys()]);
    for (const seriesKey of series) {
      const { method, route } = parseKey(seriesKey);
      let cumulative = 0;
      for (const bucket of DURATION_BUCKETS_MS) {
        cumulative += this.buckets.get(`${seriesKey}|${String(bucket)}`) ?? 0;
        lines.push(
          `http_request_duration_ms_bucket{method="${method}",route="${route}",le="${String(bucket)}"} ${String(cumulative)}`,
        );
      }
      const count = this.durationCount.get(seriesKey) ?? 0;
      lines.push(`http_request_duration_ms_bucket{method="${method}",route="${route}",le="+Inf"} ${String(count)}`);
      lines.push(`http_request_duration_ms_sum{method="${method}",route="${route}"} ${String(this.durationSum.get(seriesKey) ?? 0)}`);
      lines.push(`http_request_duration_ms_count{method="${method}",route="${route}"} ${String(count)}`);
    }
    return `${lines.join("\n")}\n`;
  }

  reset(): void {
    this.requests.clear();
    this.buckets.clear();
    this.durationSum.clear();
    this.durationCount.clear();
  }
}

export const metrics = new MetricsRegistry();

function parseKey(key: string): RequestKey {
  const [method = "", route = "", status = ""] = key.split("|");
  return { method, route, status };
}

/** Middleware Express; se registra en main.ts para cubrir también las rutas 404. */
export function metricsMiddleware(req: Request, res: Response, next: NextFunction): void {
  const started = process.hrtime.bigint();
  res.on("finish", () => {
    const route = (req.route as { path?: unknown } | undefined)?.path;
    const label = typeof route === "string" ? route : "unmatched";
    const durationMs = Number(process.hrtime.bigint() - started) / 1_000_000;
    metrics.observe(req.method, label, res.statusCode, durationMs);
  });
  next();
}

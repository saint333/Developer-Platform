import type { NextFunction, Request, Response } from "express";
import { MetricsRegistry, metrics, metricsMiddleware } from "./metrics";

describe("MetricsRegistry", () => {
  it("agrupa por método, ruta y estado y calcula el histograma", () => {
    const registry = new MetricsRegistry();
    registry.observe("GET", "/products", 200, 7);
    registry.observe("GET", "/products", 200, 40);
    registry.observe("GET", "/products", 500, 300);
    const text = registry.render();

    expect(text).toContain('http_requests_total{method="GET",route="/products",status="200"} 2');
    expect(text).toContain('http_requests_total{method="GET",route="/products",status="500"} 1');
    expect(text).toContain('http_request_duration_ms_bucket{method="GET",route="/products",le="10"} 1');
    expect(text).toContain('http_request_duration_ms_bucket{method="GET",route="/products",le="50"} 2');
    expect(text).toContain('http_request_duration_ms_bucket{method="GET",route="/products",le="500"} 3');
    expect(text).toContain('http_request_duration_ms_bucket{method="GET",route="/products",le="+Inf"} 3');
    expect(text).toContain('http_request_duration_ms_count{method="GET",route="/products"} 3');
    expect(text).toContain('http_request_duration_ms_sum{method="GET",route="/products"} 347');
  });

  it("no etiqueta rutas con IDs reales", () => {
    const registry = new MetricsRegistry();
    registry.observe("GET", "/products/:id", 200, 1);
    expect(registry.render()).not.toContain("/products/abc");
    expect(registry.render()).toContain('route="/products/:id"');
  });
});

describe("metricsMiddleware", () => {
  it("registra al terminar la respuesta y usa unmatched sin ruta", () => {
    metrics.reset();
    const listeners: (() => void)[] = [];
    const req = { method: "POST", route: undefined } as unknown as Request;
    const res = {
      statusCode: 201,
      on: (event: string, listener: () => void) => {
        if (event === "finish") {
          listeners.push(listener);
        }
        return res;
      },
    } as unknown as Response;
    const next = jest.fn() as NextFunction;

    metricsMiddleware(req, res, next);
    listeners.forEach((listener) => {
      listener();
    });
    expect(next).toHaveBeenCalled();
    expect(metrics.render()).toContain('status="201"');
    metrics.reset();
  });
});

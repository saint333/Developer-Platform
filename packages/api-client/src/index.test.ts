import { describe, expect, it, vi } from "vitest";

import { createApiClient } from "./index";

describe("createApiClient", () => {
  it("usa la URL base, la cabecera y los parámetros tipados", async () => {
    const fetchMock = vi.fn((_request: Request) =>
      Promise.resolve(
        new Response(JSON.stringify({ items: [], total: 0, page: 1, pageSize: 10 }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      ),
    );
    const client = createApiClient({
      baseUrl: "https://api.test",
      fetch: fetchMock as unknown as typeof fetch,
      headers: { Authorization: "Bearer token" },
    });

    const { response } = await client.GET("/categories", {
      params: { query: { page: 1, pageSize: 10 } },
    });

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledOnce();
    const request = fetchMock.mock.calls[0]?.[0];
    if (!request) {
      throw new Error("No se realizó la petición");
    }
    expect(request.url).toBe("https://api.test/categories?page=1&pageSize=10");
    expect(request.headers.get("authorization")).toBe("Bearer token");
  });

  it("devuelve el error tipado sin lanzar excepciones", async () => {
    const fetchMock = vi.fn((_request: Request) =>
      Promise.resolve(
        new Response(JSON.stringify({ statusCode: 401, message: "No autorizado" }), {
          status: 401,
          headers: { "content-type": "application/json" },
        }),
      ),
    );
    const client = createApiClient({
      baseUrl: "https://api.test",
      fetch: fetchMock as unknown as typeof fetch,
    });

    const { data, error, response } = await client.GET("/users/me");

    expect(response.status).toBe(401);
    expect(data).toBeUndefined();
    expect(error).toBeDefined();
  });
});

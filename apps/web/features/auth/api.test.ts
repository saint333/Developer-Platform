import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { post } = vi.hoisted(() => ({ post: vi.fn() }));

vi.mock("@saint333/api-client", () => ({
  createApiClient: () => ({ POST: post }),
}));

vi.mock("../api/client", () => ({
  API_URL: "http://localhost:4000",
  ApiError: class ApiError extends Error {
    readonly status: number;

    constructor(message: string, status: number) {
      super(message);
      this.name = "ApiError";
      this.status = status;
    }
  },
}));

import { refreshSession, REFRESH_RETRY_DELAY_MS } from "./api";

function clearCookies(): void {
  for (const cookie of document.cookie.split("; ")) {
    const name = cookie.split("=")[0];
    if (name) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
    }
  }
}

describe("refreshSession", () => {
  beforeEach(() => {
    post.mockReset();
    clearCookies();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("no llama al backend si no hay cookie CSRF", async () => {
    await expect(refreshSession()).resolves.toBeNull();
    expect(post).not.toHaveBeenCalled();
  });

  it("reintenta una vez cuando otra pestaña ya rotó el token", async () => {
    document.cookie = "csrf_token=primera";
    post.mockImplementation(() => {
      // La otra pestaña ganó la carrera y escribió la cookie nueva.
      document.cookie = "csrf_token=segunda";
      const body =
        post.mock.calls.length === 1
          ? { response: { ok: false, status: 401 } }
          : { data: { accessToken: "token-nuevo" }, response: { ok: true, status: 200 } };
      return Promise.resolve(body);
    });

    const pending = refreshSession();
    await vi.advanceTimersByTimeAsync(REFRESH_RETRY_DELAY_MS);
    await expect(pending).resolves.toBe("token-nuevo");
    expect(post).toHaveBeenCalledTimes(2);
    const [, firstInit] = post.mock.calls[0] as [string, { headers: Record<string, string> }];
    const [, secondInit] = post.mock.calls[1] as [string, { headers: Record<string, string> }];
    expect(firstInit.headers["x-csrf-token"]).toBe("primera");
    expect(secondInit.headers["x-csrf-token"]).toBe("segunda");
  });

  it("termina en anónimo si el reintento también falla", async () => {
    document.cookie = "csrf_token=primera";
    post.mockImplementation(() => Promise.resolve({ response: { ok: false, status: 401 } }));

    const pending = refreshSession();
    await vi.advanceTimersByTimeAsync(REFRESH_RETRY_DELAY_MS);
    await expect(pending).resolves.toBeNull();
    expect(post).toHaveBeenCalledTimes(2);
  });
});

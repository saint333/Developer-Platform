import { createApiClient, type components } from "@developer-platform/api-client";
import { API_URL, ApiError } from "../api/client";

export const CSRF_COOKIE = "csrf_token";
const CSRF_HEADER = "x-csrf-token";

type TokenResponse = components["schemas"]["TokenResponseDto"];

const client = createApiClient({
  baseUrl: API_URL,
  credentials: "include",
  cache: "no-store",
});

function toApiError(error: unknown, status: number): ApiError {
  const message =
    typeof error === "object" && error !== null && "message" in error && typeof error.message === "string"
      ? error.message
      : `Error ${String(status)}`;
  return new ApiError(message, status);
}

export async function login(email: string, password: string): Promise<TokenResponse> {
  const { data, error, response } = await client.POST("/auth/login", {
    body: { email, password },
  });
  if (!response.ok || data === undefined) {
    throw toApiError(error, response.status);
  }
  return data;
}

export async function refresh(csrfToken: string): Promise<TokenResponse> {
  const { data, error, response } = await client.POST("/auth/refresh", {
    headers: { [CSRF_HEADER]: csrfToken },
  });
  if (!response.ok || data === undefined) {
    throw toApiError(error, response.status);
  }
  return data;
}

export async function logout(csrfToken: string): Promise<void> {
  const { response } = await client.POST("/auth/logout", {
    headers: { [CSRF_HEADER]: csrfToken },
  });
  if (!response.ok) {
    throw new ApiError(`Error ${String(response.status)}`, response.status);
  }
}

export function readCookie(name: string): string | undefined {
  const prefix = `${name}=`;
  const raw = document.cookie
    .split("; ")
    .find((item) => item.startsWith(prefix))
    ?.slice(prefix.length);
  return raw ? decodeURIComponent(raw) : undefined;
}

export async function refreshSession(): Promise<string | null> {
  const csrfToken = readCookie(CSRF_COOKIE);
  if (!csrfToken) {
    return null;
  }
  try {
    const tokens = await refresh(csrfToken);
    return tokens.accessToken;
  } catch {
    return null;
  }
}

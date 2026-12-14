import { createApiClient, type components } from "@saint333/api-client";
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

export async function logout(csrfToken: string): Promise<void> {  const { response } = await client.POST("/auth/logout", {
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

/**
 * Renueva la sesión. Si otra pestaña rotó el token al mismo tiempo, la petición perdedora recibe
 * 401 mientras el ganador ya escribió la cookie nueva: un segundo intento usa esa cookie y conserva
 * la sesión (ADR 044). El número de intentos y la espera son fijos y acotados.
 */
export const REFRESH_ATTEMPTS = 2;
export const REFRESH_RETRY_DELAY_MS = 250;

export async function refreshSession(): Promise<string | null> {
  for (let attempt = 1; attempt <= REFRESH_ATTEMPTS; attempt += 1) {
    const csrfToken = readCookie(CSRF_COOKIE);
    if (!csrfToken) {
      return null;
    }
    try {
      const tokens = await refresh(csrfToken);
      return tokens.accessToken;
    } catch {
      if (attempt === REFRESH_ATTEMPTS) {
        return null;
      }
      await new Promise((resolve) => setTimeout(resolve, REFRESH_RETRY_DELAY_MS));
    }
  }
  return null;
}

/** Solicita el enlace de recuperación. El backend responde 204 exista o no la cuenta. */
export async function requestPasswordReset(email: string): Promise<void> {
  const { response } = await client.POST("/auth/forgot-password", { body: { email } });
  if (!response.ok) {
    throw new ApiError(`Error ${String(response.status)}`, response.status);
  }
}

/** Consume el token y fija la contraseña nueva. */
export async function confirmPasswordReset(token: string, newPassword: string): Promise<void> {
  const { error, response } = await client.POST("/auth/reset-password", {
    body: { token, newPassword },
  });
  if (!response.ok) {
    throw toApiError(error, response.status);
  }
}

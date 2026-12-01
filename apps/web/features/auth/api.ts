import { ApiError, apiRequest } from "../api/client";

export const CSRF_COOKIE = "csrf_token";
const CSRF_HEADER = "x-csrf-token";

type TokenResponse = {
  accessToken: string;
  expiresIn: number;
};

export async function login(email: string, password: string): Promise<TokenResponse> {
  return apiRequest<TokenResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function refresh(csrfToken: string): Promise<TokenResponse> {
  return apiRequest<TokenResponse>("/auth/refresh", {
    method: "POST",
    headers: { [CSRF_HEADER]: csrfToken },
  });
}

export async function logout(csrfToken: string): Promise<void> {
  await apiRequest<undefined>("/auth/logout", {
    method: "POST",
    headers: { [CSRF_HEADER]: csrfToken },
  });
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
  } catch (error) {
    if (error instanceof ApiError) {
      return null;
    }
    return null;
  }
}

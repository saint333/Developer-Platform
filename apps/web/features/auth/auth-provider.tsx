"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { ApiError, apiRequest, type ApiRequest } from "../api/client";
import { CSRF_COOKIE, login, logout, readCookie, refreshSession } from "./api";

type AuthStatus = "loading" | "authenticated" | "anonymous";

type AuthContextValue = {
  status: AuthStatus;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  request: ApiRequest;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Mantiene el access token solo en memoria (nunca en localStorage) y usa la
 * cookie HttpOnly de refresh + la cookie CSRF para renovarlo.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const tokenRef = useRef<string | null>(null);
  const refreshPromiseRef = useRef<Promise<string | null> | null>(null);

  const ensureToken = useCallback(async (): Promise<string | null> => {
    if (tokenRef.current) {
      return tokenRef.current;
    }
    refreshPromiseRef.current ??= refreshSession().finally(() => {
      refreshPromiseRef.current = null;
    });
    const token = await refreshPromiseRef.current;
    tokenRef.current = token;
    return token;
  }, []);

  useEffect(() => {
    let active = true;
    void ensureToken().then((token) => {
      if (active) {
        setStatus(token ? "authenticated" : "anonymous");
      }
    });
    return () => {
      active = false;
    };
  }, [ensureToken]);

  const signIn = useCallback(async (email: string, password: string) => {
    const tokens = await login(email, password);
    tokenRef.current = tokens.accessToken;
    setStatus("authenticated");
  }, []);

  const signOut = useCallback(async () => {
    const csrfToken = readCookie(CSRF_COOKIE);
    try {
      if (csrfToken) {
        await logout(csrfToken);
      }
    } finally {
      tokenRef.current = null;
      setStatus("anonymous");
    }
  }, []);

  const request = useCallback(
    async <T,>(path: string, init?: RequestInit): Promise<T> => {
      let token = await ensureToken();
      if (!token) {
        setStatus("anonymous");
        throw new ApiError("Inicia sesión para continuar", 401);
      }
      try {
        return await apiRequest<T>(path, init, token);
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 401) {
          throw error;
        }
        tokenRef.current = null;
        token = await ensureToken();
        if (!token) {
          setStatus("anonymous");
          throw error;
        }
        return apiRequest<T>(path, init, token);
      }
    },
    [ensureToken],
  );

  const value = useMemo<AuthContextValue>(
    () => ({ status, signIn, signOut, request }),
    [status, signIn, signOut, request],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth debe usarse dentro de AuthProvider");
  }
  return context;
}

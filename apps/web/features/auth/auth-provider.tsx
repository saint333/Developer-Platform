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
  organizationId: string | null;
  permissions: string[];
  can: (permission: string) => boolean;
  selectOrganization: (organizationId: string) => void;
};

const ORGANIZATION_STORAGE_KEY = "active-organization-id";

type OrganizationList = { items: { id: string }[] };
type SessionContext = { userId: string; organizationId: string; permissions: string[] };

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Mantiene el access token solo en memoria (nunca en localStorage) y usa la
 * cookie HttpOnly de refresh + la cookie CSRF para renovarlo.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [organizationId, setOrganizationId] = useState<string | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const tokenRef = useRef<string | null>(null);

  /** Carga los permisos efectivos de la organización activa; sin ellos la UI no ofrece acciones. */
  const loadPermissions = useCallback(async (token: string, next: string): Promise<string[]> => {
    try {
      const session = await apiRequest<SessionContext>(
        "/auth/session",
        { headers: { "X-Organization-Id": next } },
        token,
      );
      return session.permissions;
    } catch {
      return [];
    }
  }, []);

  /**
   * Fija la organización activa antes de dar la sesión por autenticada (ADR 027): así ninguna consulta
   * de datos sale sin `X-Organization-Id`. Se conserva la elegida si sigue siendo válida; si no, la primera.
   */
  const resolveOrganization = useCallback(async (token: string): Promise<string | null> => {
    try {
      const list = await apiRequest<OrganizationList>("/organizations/me", {}, token);
      const stored = window.sessionStorage.getItem(ORGANIZATION_STORAGE_KEY);
      const ids = list.items.map((item) => item.id);
      const next = stored && ids.includes(stored) ? stored : (ids[0] ?? null);
      if (next) {
        window.sessionStorage.setItem(ORGANIZATION_STORAGE_KEY, next);
        setPermissions(await loadPermissions(token, next));
      } else {
        window.sessionStorage.removeItem(ORGANIZATION_STORAGE_KEY);
        setPermissions([]);
      }
      return next;
    } catch {
      return window.sessionStorage.getItem(ORGANIZATION_STORAGE_KEY);
    }
  }, [loadPermissions]);

  const selectOrganization = useCallback(
    (next: string) => {
      window.sessionStorage.setItem(ORGANIZATION_STORAGE_KEY, next);
      setOrganizationId(next);
      const token = tokenRef.current;
      if (token) {
        void loadPermissions(token, next).then(setPermissions);
      }
    },
    [loadPermissions],
  );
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
    void ensureToken().then(async (token) => {
      if (!token) {
        if (active) {
          setStatus("anonymous");
        }
        return;
      }
      const organization = await resolveOrganization(token);
      if (active) {
        setOrganizationId(organization);
        setStatus("authenticated");
      }
    });
    return () => {
      active = false;
    };
  }, [ensureToken, resolveOrganization]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const tokens = await login(email, password);
      tokenRef.current = tokens.accessToken;
      setOrganizationId(await resolveOrganization(tokens.accessToken));
      setStatus("authenticated");
    },
    [resolveOrganization],
  );

  const signOut = useCallback(async () => {
    const csrfToken = readCookie(CSRF_COOKIE);
    try {
      if (csrfToken) {
        await logout(csrfToken);
      }
    } finally {
      tokenRef.current = null;
      setOrganizationId(null);
      setPermissions([]);
      setStatus("anonymous");
    }
  }, []);

  const request = useCallback(
    async <T,>(path: string, init: RequestInit = {}): Promise<T> => {
      let token = await ensureToken();
      if (!token) {
        setStatus("anonymous");
        throw new ApiError("Inicia sesión para continuar", 401);
      }
      // En modo multi la organización activa viaja en cabecera; el backend la valida siempre (ADR 026).
      const headers = new Headers(init.headers);
      if (organizationId) {
        headers.set("X-Organization-Id", organizationId);
      }
      const scoped: RequestInit = { ...init, headers };
      try {
        return await apiRequest<T>(path, scoped, token);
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
        return apiRequest<T>(path, scoped, token);
      }
    },
    [ensureToken, organizationId],
  );

  const can = useCallback(
    (permission: string) => permissions.includes(permission),
    [permissions],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      signIn,
      signOut,
      request,
      organizationId,
      permissions,
      can,
      selectOrganization,
    }),
    [status, signIn, signOut, request, organizationId, permissions, can, selectOrganization],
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

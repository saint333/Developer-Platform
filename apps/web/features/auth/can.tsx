"use client";

import type { ReactNode } from "react";

import { useAuth } from "./auth-provider";

/**
 * Oculta una acción si el backend no concedería el permiso. No sustituye la autorización:
 * el backend sigue comprobando cada endpoint (AGENTS §11).
 */
export function Can({ permission, children }: { permission: string; children: ReactNode }) {
  const { can } = useAuth();
  return can(permission) ? <>{children}</> : null;
}

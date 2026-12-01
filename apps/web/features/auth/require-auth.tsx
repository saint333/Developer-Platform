"use client";

import { LoadingState } from "@developer-platform/ui";
import type { ReactNode } from "react";

import { LoginForm } from "./login-form";
import { useAuth } from "./auth-provider";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();

  if (status === "loading") {
    return <LoadingState label="Comprobando la sesión" className="mt-8" />;
  }

  if (status === "anonymous") {
    return <LoginForm />;
  }

  return <>{children}</>;
}

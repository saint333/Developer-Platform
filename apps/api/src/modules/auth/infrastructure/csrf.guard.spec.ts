import type { ExecutionContext} from "@nestjs/common";
import { ForbiddenException } from "@nestjs/common";
import { loadEnv } from "../../../config/env";
import { CSRF_COOKIE, CSRF_HEADER, CsrfGuard } from "./csrf.guard";

function contextWith(req: {
  origin?: string;
  cookies?: Record<string, string>;
  headers?: Record<string, string>;
}): ExecutionContext {
  const request = { headers: { origin: req.origin, ...req.headers }, cookies: req.cookies ?? {} };
  return { switchToHttp: () => ({ getRequest: () => request }) } as unknown as ExecutionContext;
}

describe("CsrfGuard", () => {
  const guard = new CsrfGuard();
  const token = "a".repeat(32);

  it("acepta cuando la cabecera coincide con la cookie y el origen es el permitido", () => {
    // El origen permitido sale de la configuración real: no se fija un puerto en la prueba.
    const ctx = contextWith({
      origin: loadEnv().API_CORS_ORIGIN,
      cookies: { [CSRF_COOKIE]: token },
      headers: { [CSRF_HEADER]: token },
    });
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it("rechaza si falta la cabecera CSRF", () => {
    expect(() => guard.canActivate(contextWith({ cookies: { [CSRF_COOKIE]: token } }))).toThrow(ForbiddenException);
  });

  it("rechaza si la cabecera no coincide con la cookie", () => {
    const ctx = contextWith({ cookies: { [CSRF_COOKIE]: token }, headers: { [CSRF_HEADER]: "b".repeat(32) } });
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it("rechaza si falta la cookie CSRF", () => {
    expect(() => guard.canActivate(contextWith({ headers: { [CSRF_HEADER]: token } }))).toThrow(ForbiddenException);
  });

  it("rechaza un origen no permitido aunque el token sea correcto", () => {
    const ctx = contextWith({
      origin: "https://evil.example",
      cookies: { [CSRF_COOKIE]: token },
      headers: { [CSRF_HEADER]: token },
    });
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });
});

import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import type { Request } from "express";
import { loadEnv } from "../../../config/env";

export const CSRF_COOKIE = "csrf_token";
export const CSRF_HEADER = "x-csrf-token";

/**
 * Protege rutas que usan cookies (refresh/logout) contra CSRF:
 * valida el origen y compara la cabecera X-CSRF-Token con la cookie csrf_token (double submit).
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const origin = request.headers.origin;
    if (origin !== undefined && origin !== loadEnv().API_CORS_ORIGIN) {
      throw new ForbiddenException();
    }
    const cookieToken = request.cookies[CSRF_COOKIE] as string | undefined;
    const headerToken = request.headers[CSRF_HEADER];
    if (!cookieToken || typeof headerToken !== "string" || headerToken !== cookieToken) {
      throw new ForbiddenException();
    }
    return true;
  }
}

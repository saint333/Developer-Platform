import { HttpException, Injectable, UnauthorizedException } from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";

/**
 * Exige un access token Bearer válido (estrategia JWT con comprobación de sesión).
 * Los errores HTTP de la estrategia (por ejemplo, 403 sin membresía en la organización o 400 sin
 * cabecera en modo multi) se conservan: convertirlos en 401 haría que el cliente intentara
 * refrescar la sesión por un problema de autorización.
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard("jwt") {
  override handleRequest<T>(err: unknown, user: T | false): T {
    if (err instanceof HttpException) {
      throw err;
    }
    if (err || !user) {
      throw new UnauthorizedException();
    }
    return user;
  }
}

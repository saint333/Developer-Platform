import { Injectable, UnauthorizedException } from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";

/** Exige un access token Bearer válido (estrategia JWT con comprobación de sesión). */
@Injectable()
export class JwtAuthGuard extends AuthGuard("jwt") {
  override handleRequest<T>(err: unknown, user: T | false): T {
    if (err || !user) {
      throw new UnauthorizedException();
    }
    return user;
  }
}

import { Injectable, UnauthorizedException } from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";

/**
 * Exige un access token Bearer válido y una sesión activa, sin organización (ADR 027).
 * Solo para endpoints de descubrimiento previos a la selección de organización.
 */
@Injectable()
export class IdentityGuard extends AuthGuard("jwt-identity") {
  override handleRequest<T>(err: unknown, user: T | false): T {
    if (err || !user) {
      throw new UnauthorizedException();
    }
    return user;
  }
}

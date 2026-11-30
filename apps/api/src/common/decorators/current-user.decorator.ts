import type { ExecutionContext } from "@nestjs/common";
import { createParamDecorator } from "@nestjs/common";
import type { AuthenticatedUser } from "../../modules/auth/infrastructure/jwt.strategy";

/** Inyecta el usuario autenticado que dejó JwtAuthGuard en la petición. */
export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext): AuthenticatedUser => {
  return context.switchToHttp().getRequest<{ user: AuthenticatedUser }>().user;
});

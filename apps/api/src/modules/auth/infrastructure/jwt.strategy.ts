import { Injectable, UnauthorizedException } from "@nestjs/common";
import type { Request } from "express";
import { PassportStrategy } from "@nestjs/passport";
import { ExtractJwt, Strategy } from "passport-jwt";
import { loadEnv } from "../../../config/env";
import { PrismaService } from "../../../infrastructure/prisma/prisma.module";
import { OrganizationContextService } from "../../organizations/organization-context.service";
import { TenantUnitOfWork } from "../../../infrastructure/prisma/tenant-unit-of-work";
import { AccessTokenPayload, SessionService } from "../application/session.service";

export interface AuthenticatedUser {
  id: string;
  sessionId: string;
  organizationId: string;
  permissions: string[];
}

/** Valida el access token, que la sesión siga activa y carga los permisos del usuario. */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly sessions: SessionService,
    private readonly prisma: PrismaService,
    private readonly organizationContext: OrganizationContextService,
    private readonly unitOfWork: TenantUnitOfWork,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: loadEnv().JWT_SECRET,
      algorithms: ["HS256"],
      passReqToCallback: true,
    });
  }

  async validate(request: Request, payload: AccessTokenPayload): Promise<AuthenticatedUser> {
    // La comprobación de sesión y de membresía necesita contexto de usuario en PostgreSQL:
    // las políticas de `organization_members` y `user_roles` se basan en `app.user_id` (ADR 046).
    return this.unitOfWork.run({ userId: payload.sub, organizationId: null }, () =>
      this.loadUser(request, payload),
    );
  }

  private async loadUser(request: Request, payload: AccessTokenPayload): Promise<AuthenticatedUser> {
    const active = await this.sessions.isSessionActive(payload.sub, payload.sid);
    if (!active) {
      throw new UnauthorizedException();
    }
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { isActive: true },
    });
    if (!user?.isActive) {
      throw new UnauthorizedException();
    }
    const access = await this.organizationContext.resolve(
      payload.sub,
      request.headers["x-organization-id"],
    );
    return {
      id: payload.sub,
      sessionId: payload.sid,
      organizationId: access.organizationId,
      permissions: access.permissions,
    };
  }
}

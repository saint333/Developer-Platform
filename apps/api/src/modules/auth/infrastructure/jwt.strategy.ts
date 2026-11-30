import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { ExtractJwt, Strategy } from "passport-jwt";
import { loadEnv } from "../../../config/env";
import { PrismaService } from "../../../infrastructure/prisma/prisma.module";
import { AccessTokenPayload, SessionService } from "../application/session.service";

export interface AuthenticatedUser {
  id: string;
  sessionId: string;
  permissions: string[];
}

/** Valida el access token, que la sesión siga activa y carga los permisos del usuario. */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly sessions: SessionService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: loadEnv().JWT_SECRET,
      algorithms: ["HS256"],
    });
  }

  async validate(payload: AccessTokenPayload): Promise<AuthenticatedUser> {
    const active = await this.sessions.isSessionActive(payload.sub, payload.sid);
    if (!active) {
      throw new UnauthorizedException();
    }
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        isActive: true,
        roles: { select: { role: { select: { permissions: { select: { permission: { select: { code: true } } } } } } } },
      },
    });
    if (!user?.isActive) {
      throw new UnauthorizedException();
    }
    const permissions = [
      ...new Set(
        user.roles.flatMap((ur) => ur.role.permissions.map((rp) => rp.permission.code)),
      ),
    ];
    return { id: payload.sub, sessionId: payload.sid, permissions };
  }
}

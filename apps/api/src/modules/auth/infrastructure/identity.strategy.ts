import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { ExtractJwt, Strategy } from "passport-jwt";
import { loadEnv } from "../../../config/env";
import { PrismaService } from "../../../infrastructure/prisma/prisma.module";
import { AccessTokenPayload, SessionService } from "../application/session.service";

/** Identidad autenticada sin organización resuelta (ADR 027). */
export interface IdentityUser {
  id: string;
  sessionId: string;
}

/**
 * Valida el access token y la sesión, sin resolver organización. Se usa solo en los endpoints de
 * descubrimiento (`/organizations/context`, `/organizations/me`), que deben funcionar antes de que
 * exista una organización seleccionada. El resto de endpoints usa `JwtStrategy` (con organización).
 */
@Injectable()
export class IdentityStrategy extends PassportStrategy(Strategy, "jwt-identity") {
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

  async validate(payload: AccessTokenPayload): Promise<IdentityUser> {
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
    return { id: payload.sub, sessionId: payload.sid };
  }
}

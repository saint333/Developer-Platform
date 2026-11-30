import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PrismaService } from "../../../infrastructure/prisma/prisma.module";
import { AuditService } from "../../audit/audit.service";
import { PasswordService } from "./password.service";
import { SessionService, TokenPair, hashToken } from "./session.service";

@Injectable()
export class AuthService {
  /** Hash real Argon2id para igualar el tiempo de respuesta cuando el usuario no existe. */
  private readonly dummyHash: Promise<string>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
  ) {
    this.dummyHash = this.passwords.hash("dummy-password-for-timing");
  }

  async login(
    email: string,
    password: string,
    meta: { userAgent?: string; ipAddress?: string },
  ): Promise<TokenPair> {
    const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    const valid = await this.passwords.verify(user?.passwordHash ?? (await this.dummyHash), password);
    if (!user || !valid || !user.isActive) {
      // Sin contraseña ni email en claro: solo el hash del email para correlacionar intentos.
      await this.audit.record({
        action: "auth.login_failed",
        entityType: "user",
        metadata: { emailHash: hashToken(email.toLowerCase()), ipAddress: meta.ipAddress },
      });
      throw new UnauthorizedException("Credenciales no válidas");
    }
    const tokens = await this.sessions.createSession(user.id, meta);
    await this.audit.record({ actorId: user.id, action: "auth.login", entityType: "session", entityId: tokens.sessionId, metadata: { ipAddress: meta.ipAddress } });
    return tokens;
  }

  async refresh(refreshToken: string, meta: { userAgent?: string; ipAddress?: string }): Promise<TokenPair> {
    try {
      return await this.sessions.rotate(refreshToken, meta);
    } catch (error) {
      await this.audit.record({ action: "auth.refresh_rejected", entityType: "session", metadata: { ipAddress: meta.ipAddress } });
      throw error;
    }
  }

  async logout(refreshToken: string): Promise<void> {
    await this.sessions.revokeByRefreshToken(refreshToken);
    await this.audit.record({ action: "auth.logout", entityType: "session" });
  }
}

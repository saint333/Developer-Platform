import { randomBytes, createHash, randomUUID } from "node:crypto";
import { Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { loadEnv } from "../../../config/env";
import type { Prisma } from "../../../infrastructure/prisma/generated/client";
import { PrismaService } from "../../../infrastructure/prisma/prisma.module";

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
}

export interface AccessTokenPayload {
  sub: string;
  sid: string;
}

/** Hash SHA-256 de un refresh token. Solo el hash se persiste. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Gestiona sesiones con refresh tokens rotativos (ADR 007 y 010).
 * - Cada login crea una sesión con una familia nueva.
 * - Cada refresh revoca el token usado y emite otro en la misma familia.
 * - Si se reutiliza un token ya revocado, se revoca toda la familia.
 * - Dos peticiones simultáneas con el mismo token son una carrera legítima (varias pestañas), no
 *   una reutilización: solo una rota y la otra recibe 401 sin destruir el sucesor (ADR 044).
 */
@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async createSession(userId: string, meta: { userAgent?: string; ipAddress?: string }): Promise<TokenPair> {
    return this.issue(userId, randomUUID(), meta);
  }

  async rotate(refreshToken: string, meta: { userAgent?: string; ipAddress?: string }): Promise<TokenPair> {
    const current = await this.prisma.session.findUnique({ where: { tokenHash: hashToken(refreshToken) } });
    if (!current) {
      throw new UnauthorizedException();
    }
    if (current.revokedAt) {
      // Reutilización de un token rotado: posible robo. Se revoca la familia completa.
      await this.revokeFamily(current.familyId);
      throw new UnauthorizedException();
    }
    if (current.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException();
    }
    const user = await this.prisma.user.findUnique({ where: { id: current.userId } });
    if (!user?.isActive) {
      await this.revokeFamily(current.familyId);
      throw new UnauthorizedException();
    }
    // Reclamación y sucesor en la misma transacción: si la escritura del sucesor falla, el token
    // no queda consumido y el cliente conserva una sesión utilizable.
    return this.prisma.$transaction(async (tx) => {
      // Revocación condicionada: solo una petición concurrente con el mismo token gana la carrera.
      const claimed = await tx.session.updateMany({
        where: { id: current.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (claimed.count !== 1) {
        // El token estaba activo al leerlo: otra petición lo rotó durante esta. Es una carrera
        // legítima, así que NO se revoca la familia y la petición perdedora solo recibe 401. La
        // reutilización de un token ya revocado sí revoca la familia (rama `revokedAt`).
        throw new UnauthorizedException();
      }
      return this.issue(current.userId, current.familyId, meta, tx);
    });
  }

  /** Revoca la sesión asociada a un refresh token (logout). Idempotente. */
  async revokeByRefreshToken(refreshToken: string): Promise<void> {
    const session = await this.prisma.session.findUnique({ where: { tokenHash: hashToken(refreshToken) } });
    if (session && !session.revokedAt) {
      await this.prisma.session.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
    }
  }

  /** Revoca una sesión concreta de un usuario. */
  async revokeSession(userId: string, sessionId: string): Promise<boolean> {
    const result = await this.prisma.session.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return result.count > 0;
  }

  /** Comprueba que la sesión del access token sigue activa (revocación inmediata). */
  async isSessionActive(userId: string, sessionId: string): Promise<boolean> {
    const session = await this.prisma.session.findFirst({
      where: { id: sessionId, userId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true },
    });
    return session !== null;
  }

  async listActive(
    userId: string,
  ): Promise<{ id: string; createdAt: Date; expiresAt: Date; userAgent: string | null; ipAddress: string | null }[]> {
    return this.prisma.session.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, createdAt: true, expiresAt: true, userAgent: true, ipAddress: true },
      orderBy: { createdAt: "desc" },
    });
  }

  /** Revoca todas las sesiones del usuario, opcionalmente conservando la actual. */
  async revokeAllForUser(userId: string, exceptSessionId?: string): Promise<number> {
    const result = await this.prisma.session.updateMany({
      where: {
        userId,
        revokedAt: null,
        ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
      },
      data: { revokedAt: new Date() },
    });
    return result.count;
  }

  private async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async issue(
    userId: string,
    familyId: string,
    meta: { userAgent?: string; ipAddress?: string },
    tx?: Prisma.TransactionClient,
  ): Promise<TokenPair> {
    const env = loadEnv();
    const refreshToken = randomBytes(48).toString("base64url");
    const expiresAt = new Date(Date.now() + env.REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);
    const client = tx ?? this.prisma;
    const session = await client.session.create({
      data: {
        userId,
        familyId,
        tokenHash: hashToken(refreshToken),
        expiresAt,
        userAgent: meta.userAgent?.slice(0, 255),
        ipAddress: meta.ipAddress?.slice(0, 64),
      },
    });
    const accessToken = await this.jwt.signAsync(
      { sub: userId, sid: session.id } satisfies AccessTokenPayload,
      { expiresIn: env.JWT_ACCESS_TTL_SECONDS },
    );
    return { accessToken, refreshToken, sessionId: session.id };
  }
}

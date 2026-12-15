import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import { createHash, randomBytes } from "node:crypto";
import { loadEnv } from "../../../config/env";
import { MailService } from "../../../common/mail/mail.service";
import { PasswordService } from "../../../common/security/password.service";
import { PrismaService } from "../../../infrastructure/prisma/prisma.module";
import { TenantUnitOfWork } from "../../../infrastructure/prisma/tenant-unit-of-work";
import { AuditService } from "../../audit/audit.service";
import { SessionService } from "./session.service";

function hashResetToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Recuperación de contraseña por correo (ADR 047).
 *
 * El token es aleatorio, se guarda solo como hash, caduca y se usa una vez. La solicitud no
 * revela si el correo existe: responde igual en todos los casos.
 */
@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
    private readonly unitOfWork: TenantUnitOfWork,
  ) {}

  /** Envía el enlace si la cuenta existe y está activa. Nunca informa del resultado. */
  async request(email: string): Promise<void> {
    // Sin organización: la recuperación es previa al acceso y la auditoría es de plataforma.
    return this.unitOfWork.run({ userId: null, organizationId: null }, () =>
      this.requestInContext(email),
    );
  }

  private async requestInContext(email: string): Promise<void> {
    const normalized = email.toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email: normalized },
      select: { id: true, email: true, name: true, isActive: true },
    });

    if (!user?.isActive) {
      await this.audit.record({
        action: "auth.password_reset_requested_unknown",
        entityType: "user",
        metadata: { emailHash: hashResetToken(normalized) },
      });
      return;
    }

    const env = loadEnv();
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + env.PASSWORD_RESET_TTL_MINUTES * 60 * 1000);

    // Un enlace válido por usuario: los anteriores dejan de servir.
    await this.prisma.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    await this.prisma.passwordResetToken.create({
      data: { userId: user.id, tokenHash: hashResetToken(token), expiresAt },
    });

    const link = `${env.WEB_ORIGIN}/reset-password?token=${encodeURIComponent(token)}`;
    try {
      await this.mail.send({
        to: user.email,
        subject: "Restablece tu contraseña",
        text: [
          `Hola ${user.name},`,
          "",
          "Recibimos una solicitud para restablecer tu contraseña.",
          `Abre este enlace para elegir una nueva. Caduca en ${String(env.PASSWORD_RESET_TTL_MINUTES)} minutos:`,
          link,
          "",
          "Si no lo pediste, ignora este correo: tu contraseña no cambia.",
        ].join("\n"),
      });
    } catch (error) {
      // El envío fallido no se comunica al cliente: la respuesta es neutra en todos los casos.
      this.logger.error(`No se pudo enviar el correo de recuperación: ${String(error)}`);
    }

    await this.audit.record({
      actorId: user.id,
      action: "auth.password_reset_requested",
      entityType: "user",
      entityId: user.id,
    });
  }

  /** Consume el token y fija la contraseña nueva. Revoca todas las sesiones del usuario. */
  async confirm(token: string, newPassword: string): Promise<void> {
    return this.unitOfWork.run({ userId: null, organizationId: null }, () =>
      this.confirmInContext(token, newPassword),
    );
  }

  private async confirmInContext(token: string, newPassword: string): Promise<void> {
    const tokenHash = hashResetToken(token);
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: { select: { id: true, isActive: true } } },
    });

    if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now() || !record.user.isActive) {
      throw new BadRequestException("El enlace no es válido o ha caducado");
    }

    const passwordHash = await this.passwords.hash(newPassword);
    // Uso único: la condición `usedAt: null` evita que dos peticiones consuman el mismo token.
    const claimed = await this.prisma.passwordResetToken.updateMany({
      where: { id: record.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (claimed.count !== 1) {
      throw new BadRequestException("El enlace no es válido o ha caducado");
    }

    await this.prisma.user.update({ where: { id: record.userId }, data: { passwordHash } });
    await this.sessions.revokeAllForUser(record.userId);
    await this.audit.record({
      actorId: record.userId,
      action: "auth.password_reset",
      entityType: "user",
      entityId: record.userId,
    });
  }
}

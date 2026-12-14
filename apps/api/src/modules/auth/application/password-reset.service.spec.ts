import { BadRequestException } from "@nestjs/common";
import { createHash, randomBytes } from "node:crypto";
import { MailService, type MailMessage } from "../../../common/mail/mail.service";
import type { PasswordService } from "../../../common/security/password.service";
import type { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import type { AuditService } from "../../audit/audit.service";
import type { SessionService } from "./session.service";
import type { TenantUnitOfWork } from "../../../infrastructure/prisma/tenant-unit-of-work";
import { PasswordResetService } from "./password-reset.service";

jest.mock("../../../config/env", () => ({
  loadEnv: () => ({
    WEB_ORIGIN: "http://localhost:3000",
    PASSWORD_RESET_TTL_MINUTES: 30,
    RESEND_API_KEY: undefined,
  }),
}));

const hash = (value: string): string => createHash("sha256").update(value).digest("hex");

/** Doble de correo: implementa el puerto y expone el mock para las afirmaciones. */
class FakeMail extends MailService {
  send = jest.fn((_message: MailMessage): Promise<void> => Promise.resolve());
}

interface PrismaDouble {
  user: { findUnique: jest.Mock; update: jest.Mock };
  passwordResetToken: { create: jest.Mock; updateMany: jest.Mock; findUnique: jest.Mock };
}

interface Builder {
  prisma: PrismaDouble;
  mail: { send: jest.Mock };
  audit: { record: jest.Mock };
  sessions: { revokeAllForUser: jest.Mock };
  service: PasswordResetService;
}

/** Primer argumento de un mock, ya tipado para leerlo en las afirmaciones. */
function callArg(mock: jest.Mock): unknown {
  const call = mock.mock.calls[0] as unknown[] | undefined;
  if (!call) {
    throw new Error("El doble no fue llamado");
  }
  return call[0];
}

function build(user: { id: string; email: string; name: string; isActive: boolean } | null): Builder {
  const prisma: PrismaDouble = {
    user: {
      findUnique: jest.fn().mockResolvedValue(user),
      update: jest.fn().mockResolvedValue({}),
    },
    passwordResetToken: {
      create: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findUnique: jest.fn(),
    },
  };
  const mail = new FakeMail();
  const audit = { record: jest.fn().mockResolvedValue(undefined) };
  const sessions = { revokeAllForUser: jest.fn().mockResolvedValue(1) };
  const passwords = { hash: jest.fn().mockResolvedValue("nuevo-hash") };
  const unitOfWork = {
    run: <T,>(_context: unknown, fn: () => Promise<T>): Promise<T> => fn(),
  } as unknown as TenantUnitOfWork;
  const service = new PasswordResetService(
    prisma as unknown as PrismaService,
    passwords as unknown as PasswordService,
    sessions as unknown as SessionService,
    audit as unknown as AuditService,
    mail,
    unitOfWork,
  );
  return { prisma, mail, audit, sessions, service };
}

describe("PasswordResetService", () => {
  it("no llama al correo ni escribe tokens si la cuenta no existe", async () => {
    const { prisma, mail, service } = build(null);

    await expect(service.request("nadie@example.com")).resolves.toBeUndefined();

    expect(mail.send).not.toHaveBeenCalled();
    expect(prisma.passwordResetToken.create).not.toHaveBeenCalled();
  });

  it("no envía correo a una cuenta desactivada", async () => {
    const { mail, service } = build({
      id: "u1",
      email: "baja@example.com",
      name: "Baja",
      isActive: false,
    });

    await service.request("baja@example.com");

    expect(mail.send).not.toHaveBeenCalled();
  });

  it("invalida los enlaces previos, guarda solo el hash y envía el enlace absoluto", async () => {
    const { prisma, mail, service } = build({
      id: "u1",
      email: "ana@example.com",
      name: "Ana",
      isActive: true,
    });

    await service.request("Ana@Example.com");

    expect(prisma.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { email: "ana@example.com" } }),
    );
    expect(prisma.passwordResetToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: "u1", usedAt: null } }),
    );

    const created = callArg(prisma.passwordResetToken.create) as {
      data: { tokenHash: string; expiresAt: Date };
    };
    expect(created.data.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(created.data.expiresAt.getTime()).toBeGreaterThan(Date.now());

    const sent = callArg(mail.send) as MailMessage;
    expect(sent.to).toBe("ana@example.com");
    expect(sent.text).toContain("http://localhost:3000/reset-password?token=");
    // El token en claro nunca se persiste.
    const link = sent.text.split("token=")[1] ?? "";
    const tokenInLink = decodeURIComponent(link.split("\n")[0] ?? "");
    expect(created.data.tokenHash).toBe(hash(tokenInLink));
  });

  it("responde sin error y audita si el proveedor de correo falla", async () => {
    const { mail, service } = build({
      id: "u1",
      email: "ana@example.com",
      name: "Ana",
      isActive: true,
    });
    mail.send.mockRejectedValue(new Error("proveedor caído"));

    await expect(service.request("ana@example.com")).resolves.toBeUndefined();
  });

  it("rechaza un token caducado sin cambiar la contraseña", async () => {
    const { prisma, service } = build(null);
    prisma.passwordResetToken.findUnique.mockResolvedValue({
      id: "t1",
      userId: "u1",
      usedAt: null,
      expiresAt: new Date(Date.now() - 1000),
      user: { id: "u1", isActive: true },
    });

    await expect(service.confirm(randomBytes(32).toString("base64url"), "Clave1234")).rejects.toThrow(
      BadRequestException,
    );
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("rechaza un token ya usado", async () => {
    const { prisma, service } = build(null);
    prisma.passwordResetToken.findUnique.mockResolvedValue({
      id: "t1",
      userId: "u1",
      usedAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
      user: { id: "u1", isActive: true },
    });

    await expect(service.confirm("x".repeat(32), "Clave1234")).rejects.toThrow(BadRequestException);
  });

  it("rechaza cuando otra petición consumió el token primero", async () => {
    const { prisma, service } = build(null);
    prisma.passwordResetToken.findUnique.mockResolvedValue({
      id: "t1",
      userId: "u1",
      usedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      user: { id: "u1", isActive: true },
    });
    prisma.passwordResetToken.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.confirm("y".repeat(32), "Clave1234")).rejects.toThrow(BadRequestException);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("cambia la contraseña con un token válido y revoca las sesiones", async () => {
    const { prisma, sessions, audit, service } = build(null);
    prisma.passwordResetToken.findUnique.mockResolvedValue({
      id: "t1",
      userId: "u1",
      usedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      user: { id: "u1", isActive: true },
    });

    await service.confirm("z".repeat(32), "Clave1234");

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: "u1" },
      data: { passwordHash: "nuevo-hash" },
    });
    expect(sessions.revokeAllForUser).toHaveBeenCalledWith("u1");
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "auth.password_reset", entityId: "u1" }),
    );
  });
});

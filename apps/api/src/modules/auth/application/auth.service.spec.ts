import { UnauthorizedException } from "@nestjs/common";
import type { PrismaService } from "../../../infrastructure/prisma/prisma.module";
import { PasswordService } from "../../../common/security/password.service";
import type { AuditService } from "../../audit/audit.service";
import { AuthService } from "./auth.service";
import type { SessionService } from "./session.service";
import type { TenantUnitOfWork } from "../../../infrastructure/prisma/tenant-unit-of-work";

/** Unidad de trabajo de paso: el test no abre transacciones reales. */
function passthroughUnitOfWork(): TenantUnitOfWork {
  return {
    run: <T>(_context: unknown, fn: () => Promise<T>) => fn(),
  } as unknown as TenantUnitOfWork;
}

describe("AuthService.changePassword", () => {
  function build(valid: boolean) {
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({ passwordHash: "current-hash", isActive: true }),
        update: jest.fn().mockResolvedValue({}),
      },
    };
    const passwords = new PasswordService();
    jest.spyOn(passwords, "hash").mockResolvedValue("new-hash");
    const verify = jest.spyOn(passwords, "verify").mockResolvedValue(valid);
    const sessions = { revokeAllForUser: jest.fn().mockResolvedValue(1) };
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    const service = new AuthService(
      prisma as unknown as PrismaService,
      passwords,
      sessions as unknown as SessionService,
      audit as unknown as AuditService,
      passthroughUnitOfWork(),
    );
    return { service, prisma, verify, sessions, audit };
  }

  it("actualiza el hash, revoca las demás sesiones y audita el cambio", async () => {
    const { service, prisma, verify, sessions, audit } = build(true);
    await service.changePassword("u1", "current-session", "Actual123", "Nueva12345");
    expect(verify).toHaveBeenCalledWith("current-hash", "Actual123");
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: "u1" },
      data: { passwordHash: "new-hash" },
    });
    expect(sessions.revokeAllForUser).toHaveBeenCalledWith("u1", "current-session");
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "auth.password_changed" }));
  });

  it("rechaza con 401 si la contraseña actual no coincide y no cambia nada", async () => {
    const { service, prisma, sessions } = build(false);
    await expect(service.changePassword("u1", "s1", "incorrecta", "Nueva12345")).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(sessions.revokeAllForUser).not.toHaveBeenCalled();
  });
});

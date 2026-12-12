import { UnauthorizedException } from "@nestjs/common";
import type { JwtService } from "@nestjs/jwt";
import type { PrismaService } from "../../../infrastructure/prisma/prisma.module";
import { hashToken, SessionService } from "./session.service";

describe("SessionService.rotate", () => {
  const future = new Date(Date.now() + 60_000);
  const meta = { userAgent: "jest", ipAddress: "127.0.0.1" };

  function build(session: Record<string, unknown> | null) {
    const prisma = {
      session: {
        findUnique: jest.fn().mockResolvedValue(session),
        update: jest.fn().mockResolvedValue({}),
        create: jest.fn().mockResolvedValue({}),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      user: { findUnique: jest.fn().mockResolvedValue({ id: "u1", isActive: true }) },
      $transaction: jest.fn(),
    };
    // Transacción interactiva: el callback recibe el mismo cliente simulado.
    prisma.$transaction.mockImplementation((operation: unknown): Promise<unknown> =>
      typeof operation === "function" ? (operation as (tx: unknown) => Promise<unknown>)(prisma) : Promise.resolve(operation),
    );
    const jwt = { signAsync: jest.fn().mockResolvedValue("access") };
    const service = new SessionService(prisma as unknown as PrismaService, jwt as unknown as JwtService);
    return { service, prisma };
  }

  it("busca el token por su hash SHA-256, nunca en claro", async () => {
    const { service, prisma } = build(null);
    await expect(service.rotate("plain-token", meta)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.session.findUnique).toHaveBeenCalledWith({
      where: { tokenHash: hashToken("plain-token") },
    });
  });

  it("revoca la sesión usada al rotar y emite una nueva en la misma familia", async () => {
    const { service, prisma } = build({
      id: "s1", userId: "u1", familyId: "f1", revokedAt: null, expiresAt: future,
    });
    await service.rotate("valid-token", meta);
    expect(prisma.session.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "s1", revokedAt: null } }),
    );
    const [createArgs] = prisma.session.create.mock.calls[0] as [{ data: { familyId: string } }];
    expect(createArgs.data.familyId).toBe("f1");
  });

  it("reutilizar un token revocado revoca toda la familia y rechaza con 401", async () => {
    const { service, prisma } = build({
      id: "s1", userId: "u1", familyId: "f1", revokedAt: new Date(), expiresAt: future,
    });
    await expect(service.rotate("reused-token", meta)).rejects.toBeInstanceOf(UnauthorizedException);
    const [revokeArgs] = prisma.session.updateMany.mock.calls[0] as [{ where: { familyId: string } }];
    expect(revokeArgs.where.familyId).toBe("f1");
    expect(prisma.session.create).not.toHaveBeenCalled();
  });

  it("si otro refresco gana la carrera, rechaza sin revocar la familia ni emitir token", async () => {
    const { service, prisma } = build({
      id: "s1", userId: "u1", familyId: "f1", revokedAt: null, expiresAt: future,
    });
    // La revocación condicionada no cambia nada: otra petición rotó el token durante esta.
    prisma.session.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.rotate("raced-token", meta)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.session.create).not.toHaveBeenCalled();
    // Una sola llamada a updateMany: no hay revocación de familia que destruya el sucesor válido.
    expect(prisma.session.updateMany).toHaveBeenCalledTimes(1);
  });

  it("reclama el token y emite el sucesor en la misma transacción", async () => {
    const { service, prisma } = build({
      id: "s1", userId: "u1", familyId: "f1", revokedAt: null, expiresAt: future,
    });
    await service.rotate("valid-token", meta);
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function));
    expect(prisma.session.create).toHaveBeenCalledTimes(1);
  });

  it("rechaza sesiones expiradas sin emitir token nuevo", async () => {
    const { service, prisma } = build({
      id: "s1", userId: "u1", familyId: "f1", revokedAt: null, expiresAt: new Date(Date.now() - 1000),
    });
    await expect(service.rotate("expired-token", meta)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.session.create).not.toHaveBeenCalled();
  });

  it("revoca todas las sesiones del usuario conservando la actual", async () => {
    const { service, prisma } = build(null);
    await service.revokeAllForUser("u1", "current");
    expect(prisma.session.updateMany).toHaveBeenCalledWith({
      where: { userId: "u1", revokedAt: null, id: { not: "current" } },
      data: { revokedAt: expect.any(Date) as unknown },
    });
  });
});

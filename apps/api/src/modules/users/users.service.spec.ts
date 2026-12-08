import { ConflictException } from "@nestjs/common";
import type { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { Prisma } from "../../infrastructure/prisma/generated/client";
import { PasswordService } from "../../common/security/password.service";
import type { AuditService } from "../audit";
import { UsersService } from "./users.service";

const ORG = "org-1";

describe("UsersService", () => {
  const row = {
    id: "u1",
    email: "persona@example.com",
    name: "Persona",
    isActive: true,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
  };

  function build() {
    const prisma = {
      user: {
        findMany: jest.fn().mockResolvedValue([row]),
        count: jest.fn().mockResolvedValue(1),
        findFirst: jest.fn().mockResolvedValue(row),
        create: jest.fn().mockResolvedValue(row),
        update: jest.fn().mockResolvedValue(row),
      },
      session: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      organizationMember: { findFirst: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn().mockResolvedValue([[row], 1]),
    };
    const passwords = new PasswordService();
    const hash = jest.spyOn(passwords, "hash").mockResolvedValue("hashed");
    jest.spyOn(passwords, "verify").mockResolvedValue(false);
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    const service = new UsersService(
      prisma as unknown as PrismaService,
      passwords,
      audit as unknown as AuditService,
    );
    return { service, prisma, hash, audit };
  }

  it("crea el usuario con email normalizado, contraseña hasheada y membresía en la organización", async () => {
    const { service, prisma, hash, audit } = build();
    await service.create(
      ORG,
      { email: "Persona@Example.com", name: "Persona", password: "Contraseña123" },
      "admin",
    );
    expect(hash).toHaveBeenCalledWith("Contraseña123");
    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          email: "persona@example.com",
          name: "Persona",
          passwordHash: "hashed",
          organizationMembers: { create: { organizationId: ORG, status: "ACTIVE" } },
        },
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "user.created", actorId: "admin", organizationId: ORG }),
    );
  });

  it("traduce el email duplicado a 409 sin devolver detalles de Prisma", async () => {
    const { service, prisma } = build();
    prisma.user.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint", { code: "P2002", clientVersion: "test" }),
    );
    await expect(
      service.create(
        ORG,
        { email: "persona@example.com", name: "Persona", password: "Contraseña123" },
        "admin",
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("pagina y filtra por organización (miembros activos), email o nombre", async () => {
    const { service, prisma } = build();
    const result = await service.list(ORG, { page: 2, pageSize: 10, search: "pers" });
    expect(result.total).toBe(1);
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 10,
        take: 10,
        where: {
          organizationMembers: { some: { organizationId: ORG, status: "ACTIVE" } },
          OR: expect.any(Array) as unknown,
        },
      }),
    );
  });

  it("un restablecimiento administrativo hashea la contraseña y revoca las sesiones", async () => {
    const { service, prisma, hash, audit } = build();
    await service.update(ORG, "u1", { password: "Temporal123" }, "admin");
    expect(hash).toHaveBeenCalledWith("Temporal123");
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { email: undefined, name: undefined, passwordHash: "hashed" } }),
    );
    expect(prisma.session.updateMany).toHaveBeenCalledWith({
      where: { userId: "u1", revokedAt: null },
      data: { revokedAt: expect.any(Date) as unknown },
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "user.password_reset", organizationId: ORG }),
    );
  });

  it("rechaza cambiar un usuario que es miembro activo de otra organización", async () => {
    const { service, prisma } = build();
    prisma.organizationMember.findFirst.mockResolvedValueOnce({ id: "m2" });
    await expect(service.updateStatus(ORG, "u1", { isActive: false }, "admin")).rejects.toThrow(
      "otra organización",
    );
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("registra la desactivación con auditoría", async () => {
    const { service, audit } = build();
    await service.updateStatus(ORG, "u1", { isActive: false }, "admin");
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "user.deactivated", entityId: "u1", organizationId: ORG }),
    );
  });
});

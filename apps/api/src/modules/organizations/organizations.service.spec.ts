import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { Prisma } from "../../infrastructure/prisma/generated/client";
import type { PrismaService } from "../../infrastructure/prisma/prisma.module";
import type { AuditService } from "../audit";
import { DEFAULT_ORGANIZATION_ID } from "./organization-context.service";
import { OrganizationsService } from "./organizations.service";

const ORG_ID = "00000000-0000-4000-8000-000000000010";
const USER_ID = "00000000-0000-4000-8000-000000000011";
const ACTOR_ID = "00000000-0000-4000-8000-000000000012";

function organizationRow(overrides: Record<string, unknown> = {}) {
  return {
    id: ORG_ID,
    name: "Organización",
    slug: "organizacion",
    isActive: true,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    _count: { members: 1 },
    ...overrides,
  };
}

function memberRow(status: "ACTIVE" | "SUSPENDED" = "ACTIVE") {
  return {
    status,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    user: {
      id: USER_ID,
      email: "persona@example.com",
      name: "Persona",
      isActive: true,
      roles: [{ role: { name: "MANAGER" } }],
    },
  };
}

function createService() {
  const prisma = {
    organization: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    organizationMember: {
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      count: jest.fn(),
    },
    user: { findUnique: jest.fn() },
    role: { findFirst: jest.fn() },
    userRole: { findFirst: jest.fn(), create: jest.fn(), deleteMany: jest.fn() },
    // Cambio de organización del contexto dentro de la transacción (alta, cambio de estado).
    $queryRaw: jest.fn().mockResolvedValue([{}]),
    $transaction: jest.fn(),
  };
  prisma.$transaction.mockImplementation((callback: (tx: typeof prisma) => unknown) =>
    callback(prisma),
  );
  const audit = { record: jest.fn() };
  const service = new OrganizationsService(
    prisma as unknown as PrismaService,
    audit as unknown as AuditService,
  );
  return { service, prisma, audit };
}

describe("OrganizationsService", () => {
  it("devuelve la organización activa con su número de miembros", async () => {
    const { service, prisma } = createService();
    prisma.organization.findUnique.mockResolvedValue(organizationRow());

    await expect(service.getCurrent(ORG_ID)).resolves.toMatchObject({
      id: ORG_ID,
      _count: { members: 1 },
    });
  });

  it("no expone una organización inexistente", async () => {
    const { service, prisma } = createService();
    prisma.organization.findUnique.mockResolvedValue(null);

    await expect(service.getCurrent(ORG_ID)).rejects.toBeInstanceOf(NotFoundException);
  });

  it("actualiza y audita dentro de la misma transacción", async () => {
    const { service, prisma, audit } = createService();
    prisma.organization.update.mockResolvedValue(organizationRow({ name: "Nueva" }));

    const result = await service.updateCurrent(ORG_ID, { name: "Nueva" }, ACTOR_ID);

    expect(result.name).toBe("Nueva");
    expect(prisma.organization.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: ORG_ID } }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "organization.updated", entityId: ORG_ID }),
      prisma,
    );
  });

  it("traduce el slug duplicado a conflicto", async () => {
    const { service, prisma } = createService();
    prisma.organization.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("duplicado", {
        code: "P2002",
        clientVersion: "test",
      }),
    );

    await expect(service.updateCurrent(ORG_ID, { slug: "ocupado" }, ACTOR_ID)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it("añade un usuario registrado y reactiva una membresía suspendida", async () => {
    const { service, prisma, audit } = createService();
    prisma.user.findUnique.mockResolvedValue({ id: USER_ID, isActive: true });
    prisma.organizationMember.findUnique.mockResolvedValue({ id: "m1", status: "SUSPENDED" });
    prisma.organizationMember.findUniqueOrThrow.mockResolvedValue(memberRow("ACTIVE"));
    prisma.userRole.findFirst.mockResolvedValue(null);
    prisma.role.findFirst.mockResolvedValue({ id: "role-viewer" });

    const member = await service.addMember(ORG_ID, { email: "Persona@Example.com" }, ACTOR_ID);

    expect(prisma.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { email: "persona@example.com" } }),
    );
    expect(prisma.organizationMember.update).toHaveBeenCalledWith({
      where: { id: "m1" },
      data: { status: "ACTIVE" },
    });
    expect(member.status).toBe("ACTIVE");
    expect(prisma.userRole.create).toHaveBeenCalledWith({
      data: { organizationId: ORG_ID, userId: USER_ID, roleId: "role-viewer" },
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "organization.member_added", entityId: USER_ID }),
      prisma,
    );
  });

  it("rechaza añadir un usuario que ya está activo", async () => {
    const { service, prisma } = createService();
    prisma.user.findUnique.mockResolvedValue({ id: USER_ID, isActive: true });
    prisma.organizationMember.findUnique.mockResolvedValue({ id: "m1", status: "ACTIVE" });

    await expect(
      service.addMember(ORG_ID, { email: "persona@example.com" }, ACTOR_ID),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("rechaza añadir un email no registrado o un usuario desactivado", async () => {
    const { service, prisma } = createService();
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(
      service.addMember(ORG_ID, { email: "nadie@example.com" }, ACTOR_ID),
    ).rejects.toBeInstanceOf(NotFoundException);

    prisma.user.findUnique.mockResolvedValue({ id: USER_ID, isActive: false });
    await expect(
      service.addMember(ORG_ID, { email: "persona@example.com" }, ACTOR_ID),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("no permite suspender la propia membresía", async () => {
    const { service } = createService();
    await expect(
      service.updateMemberStatus(ORG_ID, ACTOR_ID, { status: "SUSPENDED" }, ACTOR_ID),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("suspende a otro miembro y lo audita", async () => {
    const { service, prisma, audit } = createService();
    prisma.organizationMember.findUnique.mockResolvedValue({ id: "m1" });
    prisma.organizationMember.findUniqueOrThrow.mockResolvedValue(memberRow("SUSPENDED"));

    const member = await service.updateMemberStatus(
      ORG_ID,
      USER_ID,
      { status: "SUSPENDED" },
      ACTOR_ID,
    );

    expect(member.status).toBe("SUSPENDED");
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "organization.member_suspended" }),
      prisma,
    );
  });

  it("no retira la propia membresía ni al último miembro activo", async () => {
    const { service, prisma } = createService();
    await expect(service.removeMember(ORG_ID, ACTOR_ID, ACTOR_ID)).rejects.toBeInstanceOf(
      BadRequestException,
    );

    prisma.organizationMember.findUnique.mockResolvedValue({ id: "m1", status: "ACTIVE" });
    prisma.organizationMember.count.mockResolvedValue(1);
    await expect(service.removeMember(ORG_ID, USER_ID, ACTOR_ID)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it("retira roles y membresía en una transacción", async () => {
    const { service, prisma, audit } = createService();
    prisma.organizationMember.findUnique.mockResolvedValue({ id: "m1", status: "ACTIVE" });
    prisma.organizationMember.count.mockResolvedValue(2);

    await service.removeMember(ORG_ID, USER_ID, ACTOR_ID);

    expect(prisma.userRole.deleteMany).toHaveBeenCalledWith({
      where: { organizationId: ORG_ID, userId: USER_ID },
    });
    expect(prisma.organizationMember.delete).toHaveBeenCalledWith({ where: { id: "m1" } });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "organization.member_removed" }),
      prisma,
    );
  });

  it("crea una organización con acceso inicial del actor", async () => {
    const { service, prisma } = createService();
    prisma.organization.create.mockResolvedValue(organizationRow({ slug: "sucursal-norte" }));
    prisma.organizationMember.create.mockResolvedValue({ id: "m1" });
    prisma.role.findFirst.mockResolvedValue({ id: "role-super" });

    await service.create({ name: "Sucursal Norte" }, ACTOR_ID);

    expect(prisma.organization.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: { name: "Sucursal Norte", slug: "sucursal-norte" } }),
    );
    expect(prisma.userRole.create).toHaveBeenCalledWith({
      data: { organizationId: ORG_ID, userId: ACTOR_ID, roleId: "role-super" },
    });
    // Membresía, rol y auditoría se escriben con el contexto de la organización nueva.
    const [sql, organizationId] = prisma.$queryRaw.mock.calls[0] as [TemplateStringsArray, string];
    expect(String(sql)).toContain("app.organization_id");
    expect(organizationId).toBe(ORG_ID);
  });

  it("no permite desactivar la organización predeterminada", async () => {
    const { service } = createService();
    await expect(
      service.setActive(DEFAULT_ORGANIZATION_ID, { isActive: false }, ACTOR_ID),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("mapea a 404 desactivar una organización inexistente", async () => {
    const { service, prisma } = createService();
    prisma.organization.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("no existe", {
        code: "P2025",
        clientVersion: "test",
      }),
    );

    await expect(service.setActive(ORG_ID, { isActive: true }, ACTOR_ID)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

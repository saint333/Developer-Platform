import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import type { PrismaService } from "../../infrastructure/prisma/prisma.module";
import type { AuditService } from "../audit";
import type { PermissionsService } from "../permissions";
import { RolesService } from "./roles.service";

const ORG = "org-1";
const OTHER_ORG = "org-2";
const ADMIN_PERMISSIONS = ["roles.manage", "roles.read", "users.read"];

describe("RolesService", () => {
  const role = {
    id: "r1",
    name: "MANAGER",
    description: null,
    organizationId: ORG,
    isSystem: false,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    permissions: [{ permission: { code: "users.read" } }],
    _count: { users: 2 },
  };

  function build() {
    const prisma = {
      role: {
        findMany: jest.fn().mockResolvedValue([role]),
        findFirst: jest.fn().mockResolvedValue(null),
        findFirstOrThrow: jest.fn().mockResolvedValue(role),
        create: jest.fn().mockResolvedValue(role),
        update: jest.fn().mockResolvedValue(role),
      },
      rolePermission: {
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      organizationMember: {
        findFirst: jest.fn().mockResolvedValue({ id: "m1" }),
      },
      userRole: {
        upsert: jest.fn().mockResolvedValue({}),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: jest.fn(),
    };
    // Transacción interactiva: el callback recibe el mismo cliente simulado.
    prisma.$transaction.mockImplementation((operation: unknown): Promise<unknown> =>
      typeof operation === "function"
        ? (operation as (tx: unknown) => Promise<unknown>)(prisma)
        : Promise.resolve(operation),
    );
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    const permissions = {
      findByCodes: jest.fn().mockResolvedValue([{ id: "p1", code: "users.read" }]),
    };
    const service = new RolesService(
      prisma as unknown as PrismaService,
      audit as unknown as AuditService,
      permissions as unknown as PermissionsService,
    );
    return { service, prisma, audit, permissions };
  }

  it("lista solo los roles de sistema y los de la organización del contexto", async () => {
    const { service, prisma } = build();
    await service.list(ORG);
    expect(prisma.role.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { OR: [{ isSystem: true }, { organizationId: ORG }] },
      }),
    );
  });

  it("no devuelve un rol personalizado de otra organización", async () => {
    const { service, prisma } = build();
    await expect(service.getById(OTHER_ORG, "r1")).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.role.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "r1", OR: [{ isSystem: true }, { organizationId: OTHER_ORG }] },
      }),
    );
  });

  it("crea el rol personalizado con nombre en mayúsculas, ámbito de organización y auditoría", async () => {
    const { service, prisma, audit } = build();
    await service.create(
      ORG,
      { name: "manager", permissionCodes: ["users.read"] },
      "admin",
      ADMIN_PERMISSIONS,
    );
    const [createArgs] = prisma.role.create.mock.calls[0] as [
      {
        data: {
          name: string;
          organizationId: string;
          isSystem: boolean;
          permissions: { create: { permissionId: string }[] };
        };
      },
    ];
    expect(createArgs.data.name).toBe("MANAGER");
    expect(createArgs.data.organizationId).toBe(ORG);
    expect(createArgs.data.isSystem).toBe(false);
    expect(createArgs.data.permissions.create).toEqual([{ permissionId: "p1" }]);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "role.created", organizationId: ORG }),
      expect.anything(),
    );
  });

  it("crea el rol y audita dentro de la misma transacción", async () => {
    const { service, prisma } = build();
    await service.create(
      ORG,
      { name: "MANAGER", permissionCodes: ["users.read"] },
      "admin",
      ADMIN_PERMISSIONS,
    );
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function));
  });

  it("impide crear un rol con el nombre de un rol de sistema", async () => {
    const { service, prisma } = build();
    prisma.role.findFirst.mockResolvedValue({ id: "system", isSystem: true });
    await expect(
      service.create(ORG, { name: "SUPER_ADMIN", permissionCodes: [] }, "admin", ADMIN_PERMISSIONS),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.role.create).not.toHaveBeenCalled();
  });

  it("rechaza permisos que no existen en el catálogo", async () => {
    const { service, permissions } = build();
    permissions.findByCodes.mockResolvedValue([]);
    await expect(
      service.create(
        ORG,
        { name: "MANAGER", permissionCodes: ["invented.permission"] },
        "admin",
        [...ADMIN_PERMISSIONS, "invented.permission"],
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("rechaza permisos reservados a la plataforma aunque el actor los tenga", async () => {
    const { service, permissions } = build();
    permissions.findByCodes.mockResolvedValue([{ id: "p9", code: "permissions.create" }]);
    await expect(
      service.create(
        ORG,
        { name: "MANAGER", permissionCodes: ["permissions.create"] },
        "admin",
        [...ADMIN_PERMISSIONS, "permissions.create"],
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("rechaza conceder permisos que el actor no tiene", async () => {
    const { service } = build();
    await expect(
      service.create(
        ORG,
        { name: "MANAGER", permissionCodes: ["users.read"] },
        "admin",
        ["roles.manage"],
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("un usuario sin roles.manage no puede modificar un rol", async () => {
    const { service, prisma } = build();
    await expect(
      service.update(ORG, "r1", { description: "x" }, "user", ["roles.read"]),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.role.update).not.toHaveBeenCalled();
  });

  it("no modifica roles de sistema", async () => {
    const { service, prisma } = build();
    prisma.role.findFirst.mockResolvedValue({ id: "super", isSystem: true });
    await expect(
      service.update(ORG, "super", { description: "x" }, "admin", ADMIN_PERMISSIONS),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.role.update).not.toHaveBeenCalled();
  });

  it("no modifica los permisos de un rol de sistema", async () => {
    const { service, prisma } = build();
    prisma.role.findFirst.mockResolvedValue({ id: "super", isSystem: true });
    await expect(
      service.setPermissions(
        ORG,
        "super",
        { permissionCodes: ["users.read"] },
        "admin",
        ADMIN_PERMISSIONS,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.rolePermission.deleteMany).not.toHaveBeenCalled();
  });

  it("reemplaza el conjunto completo de permisos de un rol personalizado", async () => {
    const { service, prisma } = build();
    prisma.role.findFirst.mockResolvedValue({ id: "r1", isSystem: false });
    await service.setPermissions(
      ORG,
      "r1",
      { permissionCodes: ["users.read"] },
      "admin",
      ADMIN_PERMISSIONS,
    );
    expect(prisma.rolePermission.deleteMany).toHaveBeenCalledWith({ where: { roleId: "r1" } });
    expect(prisma.rolePermission.createMany).toHaveBeenCalledWith({
      data: [{ roleId: "r1", permissionId: "p1" }],
    });
  });

  it("asigna un rol personalizado de la organización a un miembro activo", async () => {
    const { service, prisma } = build();
    prisma.role.findFirst.mockResolvedValue({
      ...role,
      permissions: [{ permission: { code: "users.read" } }],
    });
    await service.assignToUser(ORG, "r1", "u1", "admin", ADMIN_PERMISSIONS);
    expect(prisma.organizationMember.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: ORG, userId: "u1", status: "ACTIVE" },
      }),
    );
    expect(prisma.userRole.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId_roleId_organizationId: { userId: "u1", roleId: "r1", organizationId: ORG },
        },
      }),
    );
  });

  it("prohíbe asignar un rol de sistema desde la organización", async () => {
    const { service, prisma } = build();
    prisma.role.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: "super", isSystem: true });
    await expect(
      service.assignToUser(ORG, "super", "u1", "admin", ADMIN_PERMISSIONS),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.userRole.upsert).not.toHaveBeenCalled();
  });

  it("no permite asignar un rol con permisos que el actor no tiene", async () => {
    const { service, prisma } = build();
    prisma.role.findFirst.mockResolvedValue({
      ...role,
      permissions: [{ permission: { code: "sales.confirm" } }],
    });
    await expect(
      service.assignToUser(ORG, "r1", "u1", "admin", ["roles.manage"]),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.userRole.upsert).not.toHaveBeenCalled();
  });

  it("falla al asignar si el usuario no es miembro activo de la organización", async () => {
    const { service, prisma } = build();
    prisma.role.findFirst.mockResolvedValue(role);
    prisma.organizationMember.findFirst.mockResolvedValue(null);
    await expect(
      service.assignToUser(ORG, "r1", "missing", "admin", ADMIN_PERMISSIONS),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.userRole.upsert).not.toHaveBeenCalled();
  });

  it("falla al asignar si el rol no existe", async () => {
    const { service, prisma } = build();
    prisma.role.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    await expect(
      service.assignToUser(ORG, "missing", "u1", "admin", ADMIN_PERMISSIONS),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("no retira un rol de sistema desde la organización", async () => {
    const { service, prisma } = build();
    prisma.role.findFirst.mockResolvedValue({ id: "super", isSystem: true });
    await expect(
      service.removeFromUser(ORG, "super", "u1", "admin", ADMIN_PERMISSIONS),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.userRole.deleteMany).not.toHaveBeenCalled();
  });
});

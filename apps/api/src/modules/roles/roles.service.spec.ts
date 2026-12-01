import { BadRequestException, NotFoundException } from "@nestjs/common";
import type { PrismaService } from "../../infrastructure/prisma/prisma.module";
import type { AuditService } from "../audit";
import type { PermissionsService } from "../permissions";
import type { UsersService } from "../users";
import { RolesService } from "./roles.service";

describe("RolesService", () => {
  const role = {
    id: "r1",
    name: "MANAGER",
    description: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    permissions: [{ permission: { code: "users.read" } }],
    _count: { users: 2 },
  };

  function build() {
    const prisma = {
      role: {
        findMany: jest.fn().mockResolvedValue([role]),
        findUnique: jest.fn().mockResolvedValue(role),
        create: jest.fn().mockResolvedValue(role),
        update: jest.fn().mockResolvedValue(role),
      },
      rolePermission: {
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      userRole: {
        upsert: jest.fn().mockResolvedValue({}),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: jest.fn().mockResolvedValue([]),
    };
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    const users = { getById: jest.fn().mockResolvedValue({ id: "u1" }) };
    const permissions = {
      findByCodes: jest.fn().mockResolvedValue([{ id: "p1", code: "users.read" }]),
    };
    const service = new RolesService(
      prisma as unknown as PrismaService,
      audit as unknown as AuditService,
      users as unknown as UsersService,
      permissions as unknown as PermissionsService,
    );
    return { service, prisma, audit, users, permissions };
  }

  it("crea el rol con nombre en mayúsculas y sus permisos", async () => {
    const { service, prisma, audit } = build();
    await service.create({ name: "manager", permissionCodes: ["users.read"] }, "admin");
    const [createArgs] = prisma.role.create.mock.calls[0] as [
      { data: { name: string; permissions: { create: { permissionId: string }[] } } },
    ];
    expect(createArgs.data.name).toBe("MANAGER");
    expect(createArgs.data.permissions.create).toEqual([{ permissionId: "p1" }]);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "role.created" }));
  });

  it("rechaza permisos que no existen en el catálogo", async () => {
    const { service, permissions } = build();
    permissions.findByCodes.mockResolvedValue([]);
    await expect(
      service.create({ name: "MANAGER", permissionCodes: ["invented.permission"] }, "admin"),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("reemplaza el conjunto completo de permisos del rol", async () => {
    const { service, prisma } = build();
    await service.setPermissions("r1", { permissionCodes: ["users.read"] }, "admin");
    expect(prisma.rolePermission.deleteMany).toHaveBeenCalledWith({ where: { roleId: "r1" } });
    expect(prisma.rolePermission.createMany).toHaveBeenCalledWith({
      data: [{ roleId: "r1", permissionId: "p1" }],
    });
  });

  it("asigna un rol existente a un usuario existente", async () => {
    const { service, prisma } = build();
    await service.assignToUser("r1", "u1", "admin");
    expect(prisma.userRole.upsert).toHaveBeenCalled();
  });

  it("falla al asignar si el usuario no existe", async () => {
    const { service, users } = build();
    users.getById.mockRejectedValue(new NotFoundException("Usuario no encontrado"));
    await expect(service.assignToUser("r1", "missing", "admin")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("falla al asignar si el rol no existe", async () => {
    const { service, prisma } = build();
    prisma.role.findUnique.mockResolvedValue(null);
    await expect(service.assignToUser("missing", "u1", "admin")).rejects.toBeInstanceOf(NotFoundException);
  });
});

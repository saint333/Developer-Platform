import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "../../infrastructure/prisma/generated/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { AuditService } from "../audit";
import { PermissionsService } from "../permissions";
import { UsersService } from "../users";
import type { CreateRoleInput, SetPermissionsInput, UpdateRoleInput } from "./dto/role.dto";

const roleInclude = {
  permissions: {
    select: { permission: { select: { code: true } } },
    orderBy: { permission: { code: "asc" } },
  },
  _count: { select: { users: true } },
} satisfies Prisma.RoleInclude;

export type RoleRow = Prisma.RoleGetPayload<{ include: typeof roleInclude }>;

/** Roles configurables en datos (AGENTS §11). */
@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly users: UsersService,
    private readonly permissions: PermissionsService,
  ) {}

  async list(): Promise<RoleRow[]> {
    return this.prisma.role.findMany({ include: roleInclude, orderBy: { name: "asc" } });
  }

  async getById(id: string): Promise<RoleRow> {
    const role = await this.prisma.role.findUnique({ where: { id }, include: roleInclude });
    if (!role) {
      throw new NotFoundException("Rol no encontrado");
    }
    return role;
  }

  async create(input: CreateRoleInput, actorId: string): Promise<RoleRow> {
    const permissionIds = await this.resolvePermissionIds(input.permissionCodes);
    try {
      const role = await this.prisma.role.create({
        data: {
          name: input.name.toUpperCase(),
          description: input.description ?? null,
          permissions: { create: permissionIds.map((permissionId) => ({ permissionId })) },
        },
        include: roleInclude,
      });
      await this.audit.record({
        actorId,
        action: "role.created",
        entityType: "role",
        entityId: role.id,
        metadata: { permissions: input.permissionCodes },
      });
      return role;
    } catch (error) {
      throw mapUniqueRole(error);
    }
  }

  async update(id: string, input: UpdateRoleInput, actorId: string): Promise<RoleRow> {
    await this.getById(id);
    try {
      const role = await this.prisma.role.update({
        where: { id },
        data: {
          name: input.name?.toUpperCase(),
          description: input.description,
        },
        include: roleInclude,
      });
      await this.audit.record({
        actorId,
        action: "role.updated",
        entityType: "role",
        entityId: id,
        metadata: { fields: Object.keys(input) },
      });
      return role;
    } catch (error) {
      throw mapUniqueRole(error);
    }
  }

  async setPermissions(id: string, input: SetPermissionsInput, actorId: string): Promise<RoleRow> {
    await this.getById(id);
    const permissionIds = await this.resolvePermissionIds(input.permissionCodes);
    await this.prisma.$transaction([
      this.prisma.rolePermission.deleteMany({ where: { roleId: id } }),
      this.prisma.rolePermission.createMany({
        data: permissionIds.map((permissionId) => ({ roleId: id, permissionId })),
      }),
    ]);
    await this.audit.record({
      actorId,
      action: "role.permissions_set",
      entityType: "role",
      entityId: id,
      metadata: { permissions: input.permissionCodes },
    });
    return this.getById(id);
  }

  async assignToUser(roleId: string, userId: string, actorId: string): Promise<void> {
    const [role] = await Promise.all([
      this.prisma.role.findUnique({ where: { id: roleId }, select: { id: true } }),
      this.users.getById(userId),
    ]);
    if (!role) {
      throw new NotFoundException("Rol no encontrado");
    }
    await this.prisma.userRole.upsert({
      where: { userId_roleId: { userId, roleId } },
      update: {},
      create: { userId, roleId },
    });
    await this.audit.record({
      actorId,
      action: "role.assigned",
      entityType: "user",
      entityId: userId,
      metadata: { roleId },
    });
  }

  async removeFromUser(roleId: string, userId: string, actorId: string): Promise<void> {
    const result = await this.prisma.userRole.deleteMany({ where: { userId, roleId } });
    if (result.count === 0) {
      throw new NotFoundException("El usuario no tiene ese rol");
    }
    await this.audit.record({
      actorId,
      action: "role.unassigned",
      entityType: "user",
      entityId: userId,
      metadata: { roleId },
    });
  }

  private async resolvePermissionIds(codes: string[]): Promise<string[]> {
    const uniqueCodes = [...new Set(codes)];
    if (uniqueCodes.length === 0) {
      return [];
    }
    const permissions = await this.permissions.findByCodes(uniqueCodes);
    const found = new Set(permissions.map((permission) => permission.code));
    const missing = uniqueCodes.filter((code) => !found.has(code));
    if (missing.length > 0) {
      throw new BadRequestException(`Permisos inexistentes: ${missing.join(", ")}`);
    }
    return permissions.map((permission) => permission.id);
  }
}

function mapUniqueRole(error: unknown): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return new ConflictException("El nombre del rol ya existe");
  }
  return error;
}

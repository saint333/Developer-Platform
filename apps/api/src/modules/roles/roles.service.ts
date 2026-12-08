import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "../../infrastructure/prisma/generated/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { AuditService } from "../audit";
import { PermissionsService } from "../permissions";
import type { CreateRoleInput, SetPermissionsInput, UpdateRoleInput } from "./dto/role.dto";

/**
 * El catálogo de roles y permisos es global; las asignaciones (`UserRole`) son por organización
 * (ADR 026). El recuento de usuarios cuenta solo las asignaciones de la organización del contexto.
 */
function roleInclude(organizationId: string) {
  return {
    permissions: {
      select: { permission: { select: { code: true } } },
      orderBy: { permission: { code: "asc" as const } },
    },
    _count: { select: { users: { where: { organizationId } } } },
  } satisfies Prisma.RoleInclude;
}

export type RoleRow = Prisma.RoleGetPayload<{ include: ReturnType<typeof roleInclude> }>;

/** Roles configurables en datos (AGENTS §11). */
@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly permissions: PermissionsService,
  ) {}

  async list(organizationId: string): Promise<RoleRow[]> {
    return this.prisma.role.findMany({
      include: roleInclude(organizationId),
      orderBy: { name: "asc" },
    });
  }

  async getById(organizationId: string, id: string): Promise<RoleRow> {
    const role = await this.prisma.role.findUnique({
      where: { id },
      include: roleInclude(organizationId),
    });
    if (!role) {
      throw new NotFoundException("Rol no encontrado");
    }
    return role;
  }

  async create(organizationId: string, input: CreateRoleInput, actorId: string): Promise<RoleRow> {
    const permissionIds = await this.resolvePermissionIds(input.permissionCodes);
    try {
      const role = await this.prisma.role.create({
        data: {
          name: input.name.toUpperCase(),
          description: input.description ?? null,
          permissions: { create: permissionIds.map((permissionId) => ({ permissionId })) },
        },
        include: roleInclude(organizationId),
      });
      await this.audit.record({
        organizationId,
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

  async update(
    organizationId: string,
    id: string,
    input: UpdateRoleInput,
    actorId: string,
  ): Promise<RoleRow> {
    await this.getById(organizationId, id);
    try {
      const role = await this.prisma.role.update({
        where: { id },
        data: {
          name: input.name?.toUpperCase(),
          description: input.description,
        },
        include: roleInclude(organizationId),
      });
      await this.audit.record({
        organizationId,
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

  async setPermissions(
    organizationId: string,
    id: string,
    input: SetPermissionsInput,
    actorId: string,
  ): Promise<RoleRow> {
    await this.getById(organizationId, id);
    const permissionIds = await this.resolvePermissionIds(input.permissionCodes);
    await this.prisma.$transaction([
      this.prisma.rolePermission.deleteMany({ where: { roleId: id } }),
      this.prisma.rolePermission.createMany({
        data: permissionIds.map((permissionId) => ({ roleId: id, permissionId })),
      }),
    ]);
    await this.audit.record({
      organizationId,
      actorId,
      action: "role.permissions_set",
      entityType: "role",
      entityId: id,
      metadata: { permissions: input.permissionCodes },
    });
    return this.getById(organizationId, id);
  }

  async assignToUser(
    organizationId: string,
    roleId: string,
    userId: string,
    actorId: string,
  ): Promise<void> {
    const [role, membership] = await Promise.all([
      this.prisma.role.findUnique({ where: { id: roleId }, select: { id: true } }),
      this.prisma.organizationMember.findFirst({
        where: { organizationId, userId, status: "ACTIVE" },
        select: { id: true },
      }),
    ]);
    if (!role) {
      throw new NotFoundException("Rol no encontrado");
    }
    if (!membership) {
      throw new NotFoundException("Usuario no encontrado");
    }
    await this.prisma.userRole.upsert({
      where: { userId_roleId_organizationId: { userId, roleId, organizationId } },
      update: {},
      create: { organizationId, userId, roleId },
    });
    await this.audit.record({
      organizationId,
      actorId,
      action: "role.assigned",
      entityType: "user",
      entityId: userId,
      metadata: { roleId },
    });
  }

  async removeFromUser(
    organizationId: string,
    roleId: string,
    userId: string,
    actorId: string,
  ): Promise<void> {
    const result = await this.prisma.userRole.deleteMany({
      where: { organizationId, userId, roleId },
    });
    if (result.count === 0) {
      throw new NotFoundException("El usuario no tiene ese rol");
    }
    await this.audit.record({
      organizationId,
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

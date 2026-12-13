import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "../../infrastructure/prisma/generated/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { AuditService } from "../audit";
import { PermissionsService } from "../permissions";
import type { CreateRoleInput, SetPermissionsInput, UpdateRoleInput } from "./dto/role.dto";

/**
 * Permisos que solo puede conceder la plataforma. Ningún rol personalizado de una organización
 * puede incluirlos, aunque su creador los tenga (AUD-006).
 */
export const PLATFORM_ONLY_PERMISSIONS: ReadonlySet<string> = new Set([
  "permissions.create",
  "organizations.admin",
]);

/**
 * Roles de sistema (organizationId nulo, solo plataforma) y roles personalizados por organización.
 * Las asignaciones (`UserRole`) siguen siendo por organización. Un rol personalizado solo se lee,
 * modifica y asigna dentro de su organización; un rol de sistema es de solo lectura para el tenant
 * y no se asigna desde sus endpoints (AUD-006).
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

/** Cliente de la tabla de roles: sirve tanto el cliente normal como una transacción abierta. */
type RoleClient = Pick<Prisma.TransactionClient, "role">;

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
      where: { OR: [{ isSystem: true }, { organizationId }] },
      include: roleInclude(organizationId),
      orderBy: [{ isSystem: "desc" }, { name: "asc" }],
    });
  }

  async getById(organizationId: string, id: string): Promise<RoleRow> {
    const role = await this.prisma.role.findFirst({
      where: { id, OR: [{ isSystem: true }, { organizationId }] },
      include: roleInclude(organizationId),
    });
    if (!role) {
      throw new NotFoundException("Rol no encontrado");
    }
    return role;
  }

  async create(
    organizationId: string,
    input: CreateRoleInput,
    actorId: string,
    actorPermissions: string[],
  ): Promise<RoleRow> {
    this.assertCanManage(actorPermissions);
    const name = input.name.toUpperCase();
    const permissionIds = await this.resolvePermissionIds(input.permissionCodes, actorPermissions);
    try {
      // Alta y auditoría en la misma transacción: no existe un rol sin su evento (AUD-022).
      return await this.prisma.$transaction(async (tx) => {
        await this.assertNameAvailable(name, undefined, tx);
        const role = await tx.role.create({
          data: {
            name,
            description: input.description ?? null,
            organizationId,
            isSystem: false,
            permissions: { create: permissionIds.map((permissionId) => ({ permissionId })) },
          },
          include: roleInclude(organizationId),
        });
        await this.audit.record(
          {
            organizationId,
            actorId,
            action: "role.created",
            entityType: "role",
            entityId: role.id,
            metadata: { permissions: input.permissionCodes },
          },
          tx,
        );
        return role;
      });
    } catch (error) {
      throw mapUniqueRole(error);
    }
  }

  async update(
    organizationId: string,
    id: string,
    input: UpdateRoleInput,
    actorId: string,
    actorPermissions: string[],
  ): Promise<RoleRow> {
    this.assertCanManage(actorPermissions);
    try {
      // El ámbito, la disponibilidad del nombre y la mutación se comprueban dentro de la misma
      // transacción que la auditoría: si la auditoría falla, el cambio no queda aplicado.
      return await this.prisma.$transaction(async (tx) => {
        await this.getEditableRole(organizationId, id, tx);
        if (input.name) {
          await this.assertNameAvailable(input.name.toUpperCase(), id, tx);
        }
        const role = await tx.role.update({
          where: { id },
          data: {
            name: input.name?.toUpperCase(),
            description: input.description,
          },
          include: roleInclude(organizationId),
        });
        await this.audit.record(
          {
            organizationId,
            actorId,
            action: "role.updated",
            entityType: "role",
            entityId: id,
            metadata: { fields: Object.keys(input) },
          },
          tx,
        );
        return role;
      });
    } catch (error) {
      throw mapUniqueRole(error);
    }
  }

  async setPermissions(
    organizationId: string,
    id: string,
    input: SetPermissionsInput,
    actorId: string,
    actorPermissions: string[],
  ): Promise<RoleRow> {
    this.assertCanManage(actorPermissions);
    const permissionIds = await this.resolvePermissionIds(input.permissionCodes, actorPermissions);
    return this.prisma.$transaction(async (tx) => {
      await this.getEditableRole(organizationId, id, tx);
      await tx.rolePermission.deleteMany({ where: { roleId: id } });
      await tx.rolePermission.createMany({
        data: permissionIds.map((permissionId) => ({ roleId: id, permissionId })),
      });
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: "role.permissions_set",
          entityType: "role",
          entityId: id,
          metadata: { permissions: input.permissionCodes },
        },
        tx,
      );
      return tx.role.findFirstOrThrow({
        where: { id },
        include: roleInclude(organizationId),
      });
    });
  }

  async assignToUser(
    organizationId: string,
    roleId: string,
    userId: string,
    actorId: string,
    actorPermissions: string[],
  ): Promise<void> {
    this.assertCanManage(actorPermissions);
    // Rol, membresía, asignación y auditoría en una transacción: una asignación confirmada
    // siempre deja su evento.
    await this.prisma.$transaction(async (tx) => {
      const [role, membership] = await Promise.all([
        tx.role.findFirst({
          where: { id: roleId, isSystem: false, organizationId },
          select: {
            id: true,
            permissions: { select: { permission: { select: { code: true } } } },
          },
        }),
        tx.organizationMember.findFirst({
          where: { organizationId, userId, status: "ACTIVE" },
          select: { id: true },
        }),
      ]);
      if (!role) {
        // Se distingue el rol de sistema (prohibido) del rol inexistente o de otra organización.
        const systemRole = await tx.role.findFirst({
          where: { id: roleId, isSystem: true },
          select: { id: true },
        });
        if (systemRole) {
          throw new ForbiddenException("Los roles de sistema no se asignan desde la organización");
        }
        throw new NotFoundException("Rol no encontrado");
      }
      if (!membership) {
        throw new NotFoundException("Usuario no encontrado");
      }
      const granted = new Set(actorPermissions);
      const excess = role.permissions
        .map((entry) => entry.permission.code)
        .filter((code) => !granted.has(code));
      if (excess.length > 0) {
        throw new ForbiddenException(
          `No puedes asignar permisos que no tienes: ${excess.join(", ")}`,
        );
      }
      await tx.userRole.upsert({
        where: { userId_roleId_organizationId: { userId, roleId, organizationId } },
        update: {},
        create: { organizationId, userId, roleId },
      });
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: "role.assigned",
          entityType: "user",
          entityId: userId,
          metadata: { roleId },
        },
        tx,
      );
    });
  }

  async removeFromUser(
    organizationId: string,
    roleId: string,
    userId: string,
    actorId: string,
    actorPermissions: string[],
  ): Promise<void> {
    this.assertCanManage(actorPermissions);
    await this.prisma.$transaction(async (tx) => {
      const role = await this.getRoleInScope(organizationId, roleId, tx);
      if (role.isSystem) {
        throw new ForbiddenException("Los roles de sistema no se retiran desde la organización");
      }
      const result = await tx.userRole.deleteMany({
        where: { organizationId, userId, roleId },
      });
      if (result.count === 0) {
        throw new NotFoundException("El usuario no tiene ese rol");
      }
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: "role.unassigned",
          entityType: "user",
          entityId: userId,
          metadata: { roleId },
        },
        tx,
      );
    });
  }

  /**
   * Comprueba que el catálogo solicitado existe, no incluye permisos de plataforma y está contenido
   * en los permisos efectivos del actor: nadie puede conceder lo que no tiene.
   */
  private async resolvePermissionIds(
    codes: string[],
    actorPermissions: string[],
  ): Promise<string[]> {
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
    const platformOnly = uniqueCodes.filter((code) => PLATFORM_ONLY_PERMISSIONS.has(code));
    if (platformOnly.length > 0) {
      throw new ForbiddenException(
        `Permisos reservados a la plataforma: ${platformOnly.join(", ")}`,
      );
    }
    const granted = new Set(actorPermissions);
    const excess = uniqueCodes.filter((code) => !granted.has(code));
    if (excess.length > 0) {
      throw new ForbiddenException(`No puedes conceder permisos que no tienes: ${excess.join(", ")}`);
    }
    return permissions.map((permission) => permission.id);
  }

  private assertCanManage(actorPermissions: string[]): void {
    if (!actorPermissions.includes("roles.manage")) {
      throw new ForbiddenException("Falta el permiso roles.manage");
    }
  }

  /** Rechaza nombres de roles de sistema: impide crear un equivalente a SUPER_ADMIN en un tenant. */
  private async assertNameAvailable(
    name: string,
    excludeId?: string,
    client: RoleClient = this.prisma,
  ): Promise<void> {
    const reserved = await client.role.findFirst({
      where: {
        isSystem: true,
        name,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    if (reserved) {
      throw new ConflictException("El nombre está reservado por un rol de sistema");
    }
  }

  private async getEditableRole(
    organizationId: string,
    id: string,
    client: RoleClient = this.prisma,
  ): Promise<{ id: string; isSystem: boolean }> {
    const role = await this.getRoleInScope(organizationId, id, client);
    if (role.isSystem) {
      throw new ForbiddenException("Los roles de sistema solo los administra la plataforma");
    }
    return role;
  }

  private async getRoleInScope(
    organizationId: string,
    id: string,
    client: RoleClient = this.prisma,
  ): Promise<{ id: string; isSystem: boolean }> {
    const role = await client.role.findFirst({
      where: { id, OR: [{ isSystem: true }, { organizationId }] },
      select: { id: true, isSystem: true },
    });
    if (!role) {
      throw new NotFoundException("Rol no encontrado");
    }
    return role;
  }
}

function mapUniqueRole(error: unknown): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return new ConflictException("El nombre del rol ya existe en esta organización");
  }
  return error;
}

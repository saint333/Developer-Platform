import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "../../infrastructure/prisma/generated/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { setTenantOrganization } from "../../infrastructure/prisma/tenant-context";
import { slugify } from "../../common/utils/slug";
import { AuditService } from "../audit";
import type {
  AddOrganizationMemberInput,
  CreateOrganizationInput,
  UpdateOrganizationInput,
  UpdateOrganizationMemberInput,
  UpdateOrganizationStatusInput,
} from "./dto/organization.dto";
import { DEFAULT_ORGANIZATION_ID } from "./organization-context.service";

const organizationSelect = {
  id: true,
  name: true,
  slug: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { members: true } },
} satisfies Prisma.OrganizationSelect;

export type OrganizationRow = Prisma.OrganizationGetPayload<{ select: typeof organizationSelect }>;

function memberSelect(organizationId: string) {
  return {
    status: true,
    createdAt: true,
    user: {
      select: {
        id: true,
        email: true,
        name: true,
        isActive: true,
        roles: {
          where: { organizationId },
          select: { role: { select: { name: true } } },
          orderBy: { role: { name: "asc" as const } },
        },
      },
    },
  } satisfies Prisma.OrganizationMemberSelect;
}

export type OrganizationMemberRow = Prisma.OrganizationMemberGetPayload<{
  select: ReturnType<typeof memberSelect>;
}>;

/**
 * Administración de organizaciones y membresías (AUD-010).
 * - `organizations.read/manage`: administración de la organización activa (tenant).
 * - `organizations.admin`: alta, listado y suspensión de organizaciones (plataforma). Es un permiso
 *   reservado: ningún rol personalizado puede recibirlo.
 * La identidad es global; un miembro se añade por email ya registrado. Las invitaciones por correo
 * quedan fuera hasta que exista proveedor (AGENTS §17).
 */
@Injectable()
export class OrganizationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async getCurrent(organizationId: string): Promise<OrganizationRow> {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: organizationSelect,
    });
    if (!organization) {
      throw new NotFoundException("Organización no encontrada");
    }
    return organization;
  }

  async updateCurrent(
    organizationId: string,
    input: UpdateOrganizationInput,
    actorId: string,
  ): Promise<OrganizationRow> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const organization = await tx.organization.update({
          where: { id: organizationId },
          data: { name: input.name, slug: input.slug },
          select: organizationSelect,
        });
        await this.audit.record(
          {
            organizationId,
            actorId,
            action: "organization.updated",
            entityType: "organization",
            entityId: organizationId,
            metadata: { fields: Object.keys(input) },
          },
          tx,
        );
        return organization;
      });
    } catch (error) {
      throw mapUniqueSlug(error);
    }
  }

  async listMembers(organizationId: string): Promise<OrganizationMemberRow[]> {
    return this.prisma.organizationMember.findMany({
      where: { organizationId },
      select: memberSelect(organizationId),
      orderBy: [{ status: "asc" }, { user: { name: "asc" } }],
    });
  }

  async addMember(
    organizationId: string,
    input: AddOrganizationMemberInput,
    actorId: string,
  ): Promise<OrganizationMemberRow> {
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { email: input.email.toLowerCase() },
        select: { id: true, isActive: true },
      });
      if (!user) {
        throw new NotFoundException("No existe un usuario registrado con ese email");
      }
      if (!user.isActive) {
        throw new BadRequestException("El usuario está desactivado");
      }
      const existing = await tx.organizationMember.findUnique({
        where: { organizationId_userId: { organizationId, userId: user.id } },
        select: { id: true, status: true },
      });
      if (existing?.status === "ACTIVE") {
        throw new ConflictException("El usuario ya pertenece a la organización");
      }
      if (existing) {
        await tx.organizationMember.update({
          where: { id: existing.id },
          data: { status: "ACTIVE" },
        });
      } else {
        await tx.organizationMember.create({
          data: { organizationId, userId: user.id, status: "ACTIVE" },
        });
      }
      // Un miembro sin rol no puede leer ni operar en la organización: se concede el rol base.
      const hasRole = await tx.userRole.findFirst({
        where: { organizationId, userId: user.id },
        select: { roleId: true },
      });
      if (!hasRole) {
        const viewer = await tx.role.findFirst({
          where: { isSystem: true, name: "VIEWER" },
          select: { id: true },
        });
        if (viewer) {
          await tx.userRole.create({
            data: { organizationId, userId: user.id, roleId: viewer.id },
          });
        }
      }
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: "organization.member_added",
          entityType: "user",
          entityId: user.id,
        },
        tx,
      );
      return tx.organizationMember.findUniqueOrThrow({
        where: { organizationId_userId: { organizationId, userId: user.id } },
        select: memberSelect(organizationId),
      });
    });
  }

  async updateMemberStatus(
    organizationId: string,
    userId: string,
    input: UpdateOrganizationMemberInput,
    actorId: string,
  ): Promise<OrganizationMemberRow> {
    if (userId === actorId && input.status === "SUSPENDED") {
      throw new BadRequestException("No puedes suspender tu propia membresía");
    }
    return this.prisma.$transaction(async (tx) => {
      const membership = await tx.organizationMember.findUnique({
        where: { organizationId_userId: { organizationId, userId } },
        select: { id: true },
      });
      if (!membership) {
        throw new NotFoundException("Miembro no encontrado");
      }
      await tx.organizationMember.update({
        where: { id: membership.id },
        data: { status: input.status },
      });
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: input.status === "ACTIVE" ? "organization.member_activated" : "organization.member_suspended",
          entityType: "user",
          entityId: userId,
        },
        tx,
      );
      return tx.organizationMember.findUniqueOrThrow({
        where: { organizationId_userId: { organizationId, userId } },
        select: memberSelect(organizationId),
      });
    });
  }

  async removeMember(
    organizationId: string,
    userId: string,
    actorId: string,
  ): Promise<void> {
    if (userId === actorId) {
      throw new BadRequestException("No puedes retirar tu propia membresía");
    }
    await this.prisma.$transaction(async (tx) => {
      const membership = await tx.organizationMember.findUnique({
        where: { organizationId_userId: { organizationId, userId } },
        select: { id: true, status: true },
      });
      if (!membership) {
        throw new NotFoundException("Miembro no encontrado");
      }
      if (membership.status === "ACTIVE") {
        const active = await tx.organizationMember.count({
          where: { organizationId, status: "ACTIVE" },
        });
        if (active <= 1) {
          throw new BadRequestException("La organización debe conservar al menos un miembro activo");
        }
      }
      await tx.userRole.deleteMany({ where: { organizationId, userId } });
      await tx.organizationMember.delete({ where: { id: membership.id } });
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: "organization.member_removed",
          entityType: "user",
          entityId: userId,
        },
        tx,
      );
    });
  }

  /** Solo plataforma: alta de una organización y acceso inicial para quien la crea. */
  async create(input: CreateOrganizationInput, actorId: string): Promise<OrganizationRow> {
    const slug = input.slug ?? slugify(input.name);
    if (!slug) {
      throw new BadRequestException("No se pudo generar un slug a partir del nombre");
    }
    try {
      return await this.prisma.$transaction(async (tx) => {
        const organization = await tx.organization.create({
          data: { name: input.name, slug },
          select: organizationSelect,
        });
        // La organización nueva no es la del operador: la membresía, el rol y la auditoría se
        // escriben con su contexto (si no, `organization_members` y `audit_logs` los rechazan).
        // Solo afecta al resto de esta petición, que termina aquí.
        await setTenantOrganization(tx, organization.id);
        await tx.organizationMember.create({
          data: { organizationId: organization.id, userId: actorId, status: "ACTIVE" },
        });
        const systemRole = await tx.role.findFirst({
          where: { isSystem: true, name: "SUPER_ADMIN" },
          select: { id: true },
        });
        if (systemRole) {
          await tx.userRole.create({
            data: { organizationId: organization.id, userId: actorId, roleId: systemRole.id },
          });
        }
        await this.audit.record(
          {
            organizationId: organization.id,
            actorId,
            action: "organization.created",
            entityType: "organization",
            entityId: organization.id,
          },
          tx,
        );
        return organization;
      });
    } catch (error) {
      throw mapUniqueSlug(error);
    }
  }

  /** Solo plataforma. La organización predeterminada no se desactiva. */
  async setActive(
    organizationId: string,
    input: UpdateOrganizationStatusInput,
    actorId: string,
  ): Promise<OrganizationRow> {
    if (!input.isActive && organizationId === DEFAULT_ORGANIZATION_ID) {
      throw new ForbiddenException("La organización predeterminada no se puede desactivar");
    }
    try {
      return await this.prisma.$transaction(async (tx) => {
        const organization = await tx.organization.update({
          where: { id: organizationId },
          data: { isActive: input.isActive },
          select: organizationSelect,
        });
        // Puede ser una organización distinta de la del operador: la auditoría debe quedar en la
        // organización afectada para pasar la política de `audit_logs`.
        await setTenantOrganization(tx, organizationId);
        await this.audit.record(
          {
            organizationId,
            actorId,
            action: input.isActive ? "organization.activated" : "organization.deactivated",
            entityType: "organization",
            entityId: organizationId,
          },
          tx,
        );
        return organization;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
        throw new NotFoundException("Organización no encontrada");
      }
      throw error;
    }
  }

  async listAll(): Promise<OrganizationRow[]> {
    return this.prisma.organization.findMany({
      select: organizationSelect,
      orderBy: { name: "asc" },
    });
  }
}

function mapUniqueSlug(error: unknown): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return new ConflictException("El slug de la organización ya existe");
  }
  return error;
}

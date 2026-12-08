import { ForbiddenException, Injectable, BadRequestException } from "@nestjs/common";
import { loadEnv } from "../../config/env";
import { PrismaService } from "../../infrastructure/prisma/prisma.module";

/** Id fijo de la organización predeterminada (migración multiempresa, ADR 026). */
export const DEFAULT_ORGANIZATION_ID = "00000000-0000-4000-8000-000000000001";

/** Formato UUID canónico (8-4-4-4-12). */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface OrganizationAccess {
  organizationId: string;
  permissions: string[];
}

/**
 * Resuelve la organización de la petición y los permisos del usuario dentro de ella (ADR 026).
 * - single: organización predeterminada, sin selector.
 * - multi: `X-Organization-Id` obligatoria y validada contra una membresía ACTIVE de la organización activa.
 * Nunca se confía en un organizationId sin comprobar la membresía en backend.
 */
@Injectable()
export class OrganizationContextService {
  constructor(private readonly prisma: PrismaService) {}

  async resolve(userId: string, headerValue: string | string[] | undefined): Promise<OrganizationAccess> {
    const mode = loadEnv().TENANCY_MODE;
    const organizationId = mode === "single" ? DEFAULT_ORGANIZATION_ID : this.readHeader(headerValue);

    const membership = await this.prisma.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
      select: {
        status: true,
        organization: { select: { isActive: true } },
      },
    });
    if (!membership || membership.status !== "ACTIVE" || !membership.organization.isActive) {
      throw new ForbiddenException("No tienes acceso a esta organización");
    }

    const roles = await this.prisma.userRole.findMany({
      where: { userId, organizationId },
      select: {
        role: { select: { permissions: { select: { permission: { select: { code: true } } } } } },
      },
    });
    const permissions = [
      ...new Set(roles.flatMap((ur) => ur.role.permissions.map((rp) => rp.permission.code))),
    ];
    return { organizationId, permissions };
  }

  tenancyMode(): "single" | "multi" {
    return loadEnv().TENANCY_MODE;
  }

  /** Organizaciones activas en las que el usuario tiene membresía ACTIVE. */
  async listMemberships(userId: string): Promise<{ id: string; name: string; slug: string }[]> {
    const memberships = await this.prisma.organizationMember.findMany({
      where: { userId, status: "ACTIVE", organization: { isActive: true } },
      select: { organization: { select: { id: true, name: true, slug: true } } },
      orderBy: { organization: { name: "asc" } },
    });
    return memberships.map((m) => m.organization);
  }

  private readHeader(value: string | string[] | undefined): string {
    const raw = Array.isArray(value) ? value[0] : value;
    if (!raw || !UUID_PATTERN.test(raw)) {
      throw new BadRequestException("Cabecera X-Organization-Id obligatoria y válida en modo multi");
    }
    return raw;
  }
}

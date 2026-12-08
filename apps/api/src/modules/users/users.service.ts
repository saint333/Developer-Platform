import { ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "../../infrastructure/prisma/generated/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { PasswordService } from "../../common/security/password.service";
import { AuditService } from "../audit";
import type {
  CreateUserInput,
  ListUsersQuery,
  UpdateProfileInput,
  UpdateUserInput,
  UpdateUserStatusInput,
} from "./dto/user-input.dto";

const userSelect = {
  id: true,
  email: true,
  name: true,
  isActive: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export type UserRow = Prisma.UserGetPayload<{ select: typeof userSelect }>;

/**
 * Casos de uso de usuarios. La identidad (`User`) es global; la visibilidad y la gestión administrativa
 * se acotan a los miembros ACTIVE de la organización del contexto (ADR 026).
 * Sin Prisma en controllers (AGENTS §6).
 */
@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly audit: AuditService,
  ) {}

  async list(
    organizationId: string,
    query: ListUsersQuery,
  ): Promise<{ items: UserRow[]; total: number }> {
    const where: Prisma.UserWhereInput = {
      organizationMembers: { some: { organizationId, status: "ACTIVE" } },
      ...(query.search
        ? {
            OR: [
              { email: { contains: query.search, mode: "insensitive" } },
              { name: { contains: query.search, mode: "insensitive" } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: userSelect,
        orderBy: { createdAt: "asc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.user.count({ where }),
    ]);
    return { items, total };
  }

  /** Devuelve el usuario solo si es miembro ACTIVE de la organización; si no, no existe para ella. */
  async getById(organizationId: string, id: string): Promise<UserRow> {
    const user = await this.prisma.user.findFirst({
      where: { id, organizationMembers: { some: { organizationId, status: "ACTIVE" } } },
      select: userSelect,
    });
    if (!user) {
      throw new NotFoundException("Usuario no encontrado");
    }
    return user;
  }

  async create(organizationId: string, input: CreateUserInput, actorId: string): Promise<UserRow> {
    const passwordHash = await this.passwords.hash(input.password);
    try {
      const user = await this.prisma.user.create({
        data: {
          email: input.email.toLowerCase(),
          name: input.name,
          passwordHash,
          organizationMembers: { create: { organizationId, status: "ACTIVE" } },
        },
        select: userSelect,
      });
      await this.audit.record({
        organizationId,
        actorId,
        action: "user.created",
        entityType: "user",
        entityId: user.id,
      });
      return user;
    } catch (error) {
      throw mapUniqueEmail(error);
    }
  }

  async update(
    organizationId: string,
    id: string,
    input: UpdateUserInput,
    actorId: string,
  ): Promise<UserRow> {
    await this.getById(organizationId, id);
    await assertNotSharedWithOtherOrganization(this.prisma, organizationId, id, actorId);
    try {
      const passwordHash = input.password ? await this.passwords.hash(input.password) : undefined;
      const user = await this.prisma.user.update({
        where: { id },
        data: {
          email: input.email?.toLowerCase(),
          name: input.name,
          ...(passwordHash ? { passwordHash } : {}),
        },
        select: userSelect,
      });
      if (passwordHash) {
        // Un restablecimiento administrativo invalida los refresh tokens existentes.
        await this.prisma.session.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      await this.audit.record({
        organizationId,
        actorId,
        action: passwordHash ? "user.password_reset" : "user.updated",
        entityType: "user",
        entityId: id,
        metadata: { fields: Object.keys(input) },
      });
      return user;
    } catch (error) {
      throw mapUniqueEmail(error);
    }
  }

  async updateProfile(organizationId: string, id: string, input: UpdateProfileInput): Promise<UserRow> {
    return this.update(organizationId, id, input, id);
  }

  async updateStatus(
    organizationId: string,
    id: string,
    input: UpdateUserStatusInput,
    actorId: string,
  ): Promise<UserRow> {
    await this.getById(organizationId, id);
    await assertNotSharedWithOtherOrganization(this.prisma, organizationId, id, actorId);
    const user = await this.prisma.user.update({
      where: { id },
      data: { isActive: input.isActive },
      select: userSelect,
    });
    await this.audit.record({
      organizationId,
      actorId,
      action: input.isActive ? "user.activated" : "user.deactivated",
      entityType: "user",
      entityId: id,
    });
    return user;
  }
}

/**
 * La identidad es global: un administrador de una organización no puede cambiar credenciales ni
 * el estado de un usuario que también es miembro activo de otra (ADR 026). El propio usuario sí puede.
 */
async function assertNotSharedWithOtherOrganization(
  prisma: PrismaService,
  organizationId: string,
  id: string,
  actorId: string,
): Promise<void> {
  if (actorId === id) {
    return;
  }
  const other = await prisma.organizationMember.findFirst({
    where: { userId: id, status: "ACTIVE", organizationId: { not: organizationId } },
    select: { id: true },
  });
  if (other) {
    throw new ForbiddenException("El usuario pertenece a otra organización y no puede modificarse desde esta");
  }
}

function mapUniqueEmail(error: unknown): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return new ConflictException("El email ya está registrado");
  }
  return error;
}

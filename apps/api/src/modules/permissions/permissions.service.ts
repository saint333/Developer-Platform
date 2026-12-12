import { ConflictException, Injectable } from "@nestjs/common";
import { Prisma } from "../../infrastructure/prisma/generated/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { AuditService } from "../audit";
import type { Permission } from "../../infrastructure/prisma/generated/client";
import type { CreatePermissionInput } from "./dto/permission.dto";

/** Catálogo de permisos `recurso.acción` (AGENTS §11). */
@Injectable()
export class PermissionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<Permission[]> {
    return this.prisma.permission.findMany({ orderBy: { code: "asc" } });
  }

  /** Lectura para otros módulos (roles) sin acceder a la tabla `Permission`. */
  async findByCodes(codes: string[]): Promise<Array<Pick<Permission, "id" | "code">>> {
    return this.prisma.permission.findMany({
      where: { code: { in: codes } },
      select: { id: true, code: true },
    });
  }

  async create(input: CreatePermissionInput, actorId: string): Promise<Permission> {
    try {
      // Alta y auditoría en la misma transacción: no queda un permiso sin su evento.
      return await this.prisma.$transaction(async (tx) => {
        const permission = await tx.permission.create({
          data: { code: input.code, description: input.description ?? null },
        });
        await this.audit.record(
          {
            actorId,
            action: "permission.created",
            entityType: "permission",
            entityId: permission.id,
            metadata: { code: permission.code },
          },
          tx,
        );
        return permission;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("El permiso ya existe");
      }
      throw error;
    }
  }
}

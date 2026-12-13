import { Injectable } from "@nestjs/common";
import { Prisma, type PrismaClient } from "../../infrastructure/prisma/generated/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { currentTenantContext } from "../../infrastructure/prisma/tenant-context";

export interface AuditEntry {
  actorId?: string | null;
  /** Organización del contexto. Nulo en eventos sin organización (p. ej. login). */
  organizationId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
}

/** Registra eventos de seguridad y de negocio en `audit_logs` (AGENTS §13). */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Registra la entrada. Con `tx`, se escribe dentro de la transacción de la operación de negocio
   * (confirmación, recepción, cancelación): si esa transacción revierte, la auditoría también.
   * La organización sale del contexto de la petición cuando la entrada no la indica: la política de
   * `audit_logs` exige la organización activa y un evento suelto no puede saltársela.
   */
  async record(entry: AuditEntry, tx?: Prisma.TransactionClient): Promise<void> {
    const client: Pick<PrismaClient, "auditLog"> = tx ?? this.prisma;
    await client.auditLog.create({
      data: {
        actorId: entry.actorId ?? null,
        organizationId: entry.organizationId ?? currentTenantContext().organizationId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        metadata: entry.metadata ? (entry.metadata as Prisma.InputJsonValue) : Prisma.JsonNull,
      },
    });
  }

  async list(params: { skip: number; take: number; organizationId: string }) {
    const where = { organizationId: params.organizationId };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: params.skip, take: params.take }),
      this.prisma.auditLog.count({ where }),
    ]);
    return { items, total };
  }
}

import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "../../infrastructure/prisma/generated/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { AuditService } from "../audit";
import type {
  CreateWarehouseInput,
  ListWarehousesQuery,
  UpdateWarehouseInput,
  UpdateWarehouseStatusInput,
} from "./dto/warehouse-input.dto";

const warehouseSelect = {
  id: true,
  code: true,
  name: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.WarehouseSelect;

export type WarehouseRow = Prisma.WarehouseGetPayload<{ select: typeof warehouseSelect }>;

/** Casos de uso de almacenes. Sin borrado físico: se activan o desactivan. Todo se filtra por organización. */
@Injectable()
export class WarehousesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(
    organizationId: string,
    query: ListWarehousesQuery,
  ): Promise<{ items: WarehouseRow[]; total: number }> {
    const where: Prisma.WarehouseWhereInput = {
      organizationId,
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: "insensitive" } },
              { code: { contains: query.search, mode: "insensitive" } },
            ],
          }
        : {}),
      ...(query.isActive === undefined ? {} : { isActive: query.isActive }),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.warehouse.findMany({
        where,
        select: warehouseSelect,
        orderBy: { name: "asc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.warehouse.count({ where }),
    ]);
    return { items, total };
  }

  async getById(organizationId: string, id: string): Promise<WarehouseRow> {
    const warehouse = await this.prisma.warehouse.findFirst({
      where: { id, organizationId },
      select: warehouseSelect,
    });
    if (!warehouse) {
      throw new NotFoundException("Almacén no encontrado");
    }
    return warehouse;
  }

  async ensureExists(organizationId: string, id: string): Promise<void> {
    await this.getById(organizationId, id);
  }

  async create(
    organizationId: string,
    input: CreateWarehouseInput,
    actorId: string,
  ): Promise<WarehouseRow> {
    try {
      const warehouse = await this.prisma.warehouse.create({
        data: { organizationId, code: input.code, name: input.name },
        select: warehouseSelect,
      });
      await this.audit.record({
        actorId,
        organizationId,
        action: "warehouse.created",
        entityType: "warehouse",
        entityId: warehouse.id,
      });
      return warehouse;
    } catch (error) {
      throw mapUniqueCode(error);
    }
  }

  async update(
    organizationId: string,
    id: string,
    input: UpdateWarehouseInput,
    actorId: string,
  ): Promise<WarehouseRow> {
    await this.getById(organizationId, id);
    const warehouse = await this.prisma.warehouse.update({
      where: { id, organizationId },
      data: { name: input.name },
      select: warehouseSelect,
    });
    await this.audit.record({
      actorId,
      organizationId,
      action: "warehouse.updated",
      entityType: "warehouse",
      entityId: id,
      metadata: { fields: Object.keys(input) },
    });
    return warehouse;
  }

  async updateStatus(
    organizationId: string,
    id: string,
    input: UpdateWarehouseStatusInput,
    actorId: string,
  ): Promise<WarehouseRow> {
    await this.getById(organizationId, id);
    const warehouse = await this.prisma.warehouse.update({
      where: { id, organizationId },
      data: { isActive: input.isActive },
      select: warehouseSelect,
    });
    await this.audit.record({
      actorId,
      organizationId,
      action: input.isActive ? "warehouse.activated" : "warehouse.deactivated",
      entityType: "warehouse",
      entityId: id,
    });
    return warehouse;
  }
}

function mapUniqueCode(error: unknown): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return new ConflictException("El código del almacén ya existe");
  }
  return error;
}

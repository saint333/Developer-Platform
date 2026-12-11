import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "../../infrastructure/prisma/generated/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { AuditService } from "../audit";
import type {
  CreateSupplierInput,
  ListSuppliersQuery,
  UpdateSupplierInput,
  UpdateSupplierStatusInput,
} from "./dto/supplier-input.dto";

const supplierSelect = {
  id: true,
  code: true,
  name: true,
  taxId: true,
  contactName: true,
  email: true,
  phone: true,
  address: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.SupplierSelect;

export type SupplierRow = Prisma.SupplierGetPayload<{ select: typeof supplierSelect }>;

/** Casos de uso de proveedores. Sin acceso a Prisma desde el controller. Todo se filtra por organización. */
@Injectable()
export class SuppliersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(
    organizationId: string,
    query: ListSuppliersQuery,
  ): Promise<{ items: SupplierRow[]; total: number }> {
    const where: Prisma.SupplierWhereInput = {
      organizationId,
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: "insensitive" } },
              { code: { contains: query.search, mode: "insensitive" } },
              { taxId: { contains: query.search, mode: "insensitive" } },
            ],
          }
        : {}),
      ...(query.isActive === undefined ? {} : { isActive: query.isActive }),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.supplier.findMany({
        where,
        select: supplierSelect,
        orderBy: { name: "asc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.supplier.count({ where }),
    ]);
    return { items, total };
  }

  async getById(organizationId: string, id: string): Promise<SupplierRow> {
    const supplier = await this.prisma.supplier.findFirst({
      where: { id, organizationId },
      select: supplierSelect,
    });
    if (!supplier) {
      throw new NotFoundException("Proveedor no encontrado");
    }
    return supplier;
  }

  async create(
    organizationId: string,
    input: CreateSupplierInput,
    actorId: string,
  ): Promise<SupplierRow> {
    try {
      // Proveedor y auditoría en la misma transacción (AUD-022).
      return await this.prisma.$transaction(async (tx) => {
        const supplier = await tx.supplier.create({
          data: {
            organizationId,
            code: input.code,
            name: input.name,
            taxId: input.taxId ?? null,
            contactName: input.contactName ?? null,
            email: input.email ?? null,
            phone: input.phone ?? null,
            address: input.address ?? null,
          },
          select: supplierSelect,
        });
        await this.audit.record(
          {
            actorId,
            organizationId,
            action: "supplier.created",
            entityType: "supplier",
            entityId: supplier.id,
          },
          tx,
        );
        return supplier;
      });
    } catch (error) {
      throw mapUniqueCode(error);
    }
  }

  async update(
    organizationId: string,
    id: string,
    input: UpdateSupplierInput,
    actorId: string,
  ): Promise<SupplierRow> {
    await this.getById(organizationId, id);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const supplier = await tx.supplier.update({
          where: { id, organizationId },
          data: {
            code: input.code,
            name: input.name,
            taxId: input.taxId,
            contactName: input.contactName,
            email: input.email,
            phone: input.phone,
            address: input.address,
          },
          select: supplierSelect,
        });
        await this.audit.record(
          {
            actorId,
            organizationId,
            action: "supplier.updated",
            entityType: "supplier",
            entityId: id,
            metadata: { fields: Object.keys(input) },
          },
          tx,
        );
        return supplier;
      });
    } catch (error) {
      throw mapUniqueCode(error);
    }
  }

  async updateStatus(
    organizationId: string,
    id: string,
    input: UpdateSupplierStatusInput,
    actorId: string,
  ): Promise<SupplierRow> {
    await this.getById(organizationId, id);
    return await this.prisma.$transaction(async (tx) => {
      const supplier = await tx.supplier.update({
        where: { id, organizationId },
        data: { isActive: input.isActive },
        select: supplierSelect,
      });
      await this.audit.record(
        {
          actorId,
          organizationId,
          action: input.isActive ? "supplier.activated" : "supplier.deactivated",
          entityType: "supplier",
          entityId: id,
        },
        tx,
      );
      return supplier;
    });
  }
}

function mapUniqueCode(error: unknown): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return new ConflictException("El código de proveedor ya existe");
  }
  return error;
}

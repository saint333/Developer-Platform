import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "../../infrastructure/prisma/generated/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { AuditService } from "../audit";
import type {
  CreateCustomerInput,
  ListCustomersQuery,
  UpdateCustomerInput,
  UpdateCustomerStatusInput,
} from "./dto/customer-input.dto";

const customerSelect = {
  id: true,
  code: true,
  name: true,
  taxId: true,
  email: true,
  phone: true,
  address: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.CustomerSelect;

export type CustomerRow = Prisma.CustomerGetPayload<{ select: typeof customerSelect }>;

/** Casos de uso de clientes. Sin acceso a Prisma desde el controller. Todo se filtra por organización. */
@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(
    organizationId: string,
    query: ListCustomersQuery,
  ): Promise<{ items: CustomerRow[]; total: number }> {
    const where: Prisma.CustomerWhereInput = {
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
      this.prisma.customer.findMany({
        where,
        select: customerSelect,
        orderBy: { name: "asc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.customer.count({ where }),
    ]);
    return { items, total };
  }

  async getById(organizationId: string, id: string): Promise<CustomerRow> {
    const customer = await this.prisma.customer.findFirst({
      where: { id, organizationId },
      select: customerSelect,
    });
    if (!customer) {
      throw new NotFoundException("Cliente no encontrado");
    }
    return customer;
  }

  async create(
    organizationId: string,
    input: CreateCustomerInput,
    actorId: string,
  ): Promise<CustomerRow> {
    try {
      // Cliente y auditoría en la misma transacción (AUD-022).
      return await this.prisma.$transaction(async (tx) => {
        const customer = await tx.customer.create({
          data: {
            organizationId,
            code: input.code,
            name: input.name,
            taxId: input.taxId ?? null,
            email: input.email ?? null,
            phone: input.phone ?? null,
            address: input.address ?? null,
          },
          select: customerSelect,
        });
        await this.audit.record(
          {
            actorId,
            organizationId,
            action: "customer.created",
            entityType: "customer",
            entityId: customer.id,
          },
          tx,
        );
        return customer;
      });
    } catch (error) {
      throw mapUniqueCode(error);
    }
  }

  async update(
    organizationId: string,
    id: string,
    input: UpdateCustomerInput,
    actorId: string,
  ): Promise<CustomerRow> {
    await this.getById(organizationId, id);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const customer = await tx.customer.update({
          where: { id, organizationId },
          data: {
            code: input.code,
            name: input.name,
            taxId: input.taxId,
            email: input.email,
            phone: input.phone,
            address: input.address,
          },
          select: customerSelect,
        });
        await this.audit.record(
          {
            actorId,
            organizationId,
            action: "customer.updated",
            entityType: "customer",
            entityId: id,
            metadata: { fields: Object.keys(input) },
          },
          tx,
        );
        return customer;
      });
    } catch (error) {
      throw mapUniqueCode(error);
    }
  }

  async updateStatus(
    organizationId: string,
    id: string,
    input: UpdateCustomerStatusInput,
    actorId: string,
  ): Promise<CustomerRow> {
    await this.getById(organizationId, id);
    return await this.prisma.$transaction(async (tx) => {
      const customer = await tx.customer.update({
        where: { id, organizationId },
        data: { isActive: input.isActive },
        select: customerSelect,
      });
      await this.audit.record(
        {
          actorId,
          organizationId,
          action: input.isActive ? "customer.activated" : "customer.deactivated",
          entityType: "customer",
          entityId: id,
        },
        tx,
      );
      return customer;
    });
  }
}

function mapUniqueCode(error: unknown): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return new ConflictException("El código de cliente ya existe");
  }
  return error;
}

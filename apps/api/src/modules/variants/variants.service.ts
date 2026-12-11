import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "../../infrastructure/prisma/generated/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { AuditService } from "../audit";
import { ProductsService } from "../products";
import type {
  CreateVariantInput,
  ListVariantsQuery,
  UpdateVariantInput,
  UpdateVariantStatusInput,
} from "./dto/variant-input.dto";

const variantSelect = {
  id: true,
  productId: true,
  sku: true,
  name: true,
  price: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ProductVariantSelect;

export type VariantRow = Prisma.ProductVariantGetPayload<{ select: typeof variantSelect }>;

/** Casos de uso de variantes. Las variantes no tienen saldo propio: el inventario sigue por producto (ADR 014). Todo se filtra por organización. */
@Injectable()
export class VariantsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly products: ProductsService,
  ) {}

  async list(
    organizationId: string,
    query: ListVariantsQuery,
  ): Promise<{ items: VariantRow[]; total: number }> {
    const where: Prisma.ProductVariantWhereInput = {
      organizationId,
      ...(query.productId ? { productId: query.productId } : {}),
      ...(query.isActive === undefined ? {} : { isActive: query.isActive }),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.productVariant.findMany({
        where,
        select: variantSelect,
        orderBy: { name: "asc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.productVariant.count({ where }),
    ]);
    return { items, total };
  }

  async getById(organizationId: string, id: string): Promise<VariantRow> {
    const variant = await this.prisma.productVariant.findFirst({
      where: { id, organizationId },
      select: variantSelect,
    });
    if (!variant) {
      throw new NotFoundException("Variante no encontrada");
    }
    return variant;
  }

  async create(
    organizationId: string,
    input: CreateVariantInput,
    actorId: string,
  ): Promise<VariantRow> {
    await this.products.getById(organizationId, input.productId);
    try {
      // Variante y auditoría en la misma transacción (AUD-022).
      return await this.prisma.$transaction(async (tx) => {
        const variant = await tx.productVariant.create({
          data: {
            organizationId,
            productId: input.productId,
            sku: input.sku,
            name: input.name,
            price: input.price == null ? null : new Prisma.Decimal(input.price),
          },
          select: variantSelect,
        });
        await this.audit.record(
          {
            actorId,
            organizationId,
            action: "variant.created",
            entityType: "variant",
            entityId: variant.id,
          },
          tx,
        );
        return variant;
      });
    } catch (error) {
      throw mapUniqueSku(error);
    }
  }

  async update(
    organizationId: string,
    id: string,
    input: UpdateVariantInput,
    actorId: string,
  ): Promise<VariantRow> {
    await this.getById(organizationId, id);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const variant = await tx.productVariant.update({
          where: { id },
          data: {
            sku: input.sku,
            name: input.name,
            price:
              input.price === undefined
                ? undefined
                : input.price === null
                  ? null
                  : new Prisma.Decimal(input.price),
          },
          select: variantSelect,
        });
        await this.audit.record(
          {
            actorId,
            organizationId,
            action: "variant.updated",
            entityType: "variant",
            entityId: id,
            metadata: { fields: Object.keys(input) },
          },
          tx,
        );
        return variant;
      });
    } catch (error) {
      throw mapUniqueSku(error);
    }
  }

  async updateStatus(
    organizationId: string,
    id: string,
    input: UpdateVariantStatusInput,
    actorId: string,
  ): Promise<VariantRow> {
    await this.getById(organizationId, id);
    return await this.prisma.$transaction(async (tx) => {
      const variant = await tx.productVariant.update({
        where: { id },
        data: { isActive: input.isActive },
        select: variantSelect,
      });
      await this.audit.record(
        {
          actorId,
          organizationId,
          action: input.isActive ? "variant.activated" : "variant.deactivated",
          entityType: "variant",
          entityId: id,
        },
        tx,
      );
      return variant;
    });
  }
}

function mapUniqueSku(error: unknown): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return new ConflictException("El SKU de la variante ya existe");
  }
  return error;
}

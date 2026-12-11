import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "../../infrastructure/prisma/generated/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { AuditService } from "../audit";
import { CategoriesService } from "../categories";
import type {
  CreateProductInput,
  ListProductsQuery,
  UpdateProductInput,
  UpdateProductStatusInput,
} from "./dto/product-input.dto";

const productSelect = {
  id: true,
  sku: true,
  name: true,
  description: true,
  price: true,
  cost: true,
  isActive: true,
  category: { select: { id: true, name: true, slug: true } },
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ProductSelect;

export type ProductRow = Prisma.ProductGetPayload<{ select: typeof productSelect }>;

/** Casos de uso de productos. Sin stock: el inventario se gestiona con movimientos. Todo se filtra por organización. */
@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly categories: CategoriesService,
  ) {}

  async list(
    organizationId: string,
    query: ListProductsQuery,
  ): Promise<{ items: ProductRow[]; total: number }> {
    const where: Prisma.ProductWhereInput = {
      organizationId,
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: "insensitive" } },
              { sku: { contains: query.search, mode: "insensitive" } },
            ],
          }
        : {}),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.isActive === undefined ? {} : { isActive: query.isActive }),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        select: productSelect,
        orderBy: { name: "asc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.product.count({ where }),
    ]);
    return { items, total };
  }

  async getById(organizationId: string, id: string): Promise<ProductRow> {
    const product = await this.prisma.product.findFirst({
      where: { id, organizationId },
      select: productSelect,
    });
    if (!product) {
      throw new NotFoundException("Producto no encontrado");
    }
    return product;
  }

  async create(
    organizationId: string,
    input: CreateProductInput,
    actorId: string,
  ): Promise<ProductRow> {
    if (input.categoryId) {
      await this.assertCategory(organizationId, input.categoryId);
    }
    try {
      // Producto y auditoría en la misma transacción: no queda un alta sin trazabilidad (AUD-022).
      return await this.prisma.$transaction(async (tx) => {
        const product = await tx.product.create({
          data: {
            organizationId,
            sku: input.sku,
            name: input.name,
            description: input.description ?? null,
            price: new Prisma.Decimal(input.price),
            cost: input.cost == null ? null : new Prisma.Decimal(input.cost),
            categoryId: input.categoryId ?? null,
          },
          select: productSelect,
        });
        await this.audit.record(
          {
            actorId,
            organizationId,
            action: "product.created",
            entityType: "product",
            entityId: product.id,
          },
          tx,
        );
        return product;
      });
    } catch (error) {
      throw mapUniqueSku(error);
    }
  }

  async update(
    organizationId: string,
    id: string,
    input: UpdateProductInput,
    actorId: string,
  ): Promise<ProductRow> {
    await this.getById(organizationId, id);
    if (input.categoryId) {
      await this.assertCategory(organizationId, input.categoryId);
    }
    try {
      return await this.prisma.$transaction(async (tx) => {
        const product = await tx.product.update({
          where: { id, organizationId },
          data: {
            sku: input.sku,
            name: input.name,
            description: input.description,
            price: input.price === undefined ? undefined : new Prisma.Decimal(input.price),
            cost:
              input.cost === undefined
                ? undefined
                : input.cost === null
                  ? null
                  : new Prisma.Decimal(input.cost),
            categoryId: input.categoryId,
          },
          select: productSelect,
        });
        await this.audit.record(
          {
            actorId,
            organizationId,
            action: "product.updated",
            entityType: "product",
            entityId: id,
            metadata: { fields: Object.keys(input) },
          },
          tx,
        );
        return product;
      });
    } catch (error) {
      throw mapUniqueSku(error);
    }
  }

  async updateStatus(
    organizationId: string,
    id: string,
    input: UpdateProductStatusInput,
    actorId: string,
  ): Promise<ProductRow> {
    await this.getById(organizationId, id);
    return await this.prisma.$transaction(async (tx) => {
      const product = await tx.product.update({
        where: { id, organizationId },
        data: { isActive: input.isActive },
        select: productSelect,
      });
      await this.audit.record(
        {
          actorId,
          organizationId,
          action: input.isActive ? "product.activated" : "product.deactivated",
          entityType: "product",
          entityId: id,
        },
        tx,
      );
      return product;
    });
  }

  private async assertCategory(organizationId: string, categoryId: string): Promise<void> {
    await this.categories.ensureExists(organizationId, categoryId);
  }
}

function mapUniqueSku(error: unknown): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return new ConflictException("El SKU del producto ya existe");
  }
  return error;
}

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

/** Casos de uso de productos. Sin stock: el inventario se gestiona con movimientos. */
@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly categories: CategoriesService,
  ) {}

  async list(query: ListProductsQuery): Promise<{ items: ProductRow[]; total: number }> {
    const where: Prisma.ProductWhereInput = {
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

  async getById(id: string): Promise<ProductRow> {
    const product = await this.prisma.product.findUnique({ where: { id }, select: productSelect });
    if (!product) {
      throw new NotFoundException("Producto no encontrado");
    }
    return product;
  }

  async create(input: CreateProductInput, actorId: string): Promise<ProductRow> {
    if (input.categoryId) {
      await this.assertCategory(input.categoryId);
    }
    try {
      const product = await this.prisma.product.create({
        data: {
          sku: input.sku,
          name: input.name,
          description: input.description ?? null,
          price: new Prisma.Decimal(input.price),
          cost: input.cost == null ? null : new Prisma.Decimal(input.cost),
          categoryId: input.categoryId ?? null,
        },
        select: productSelect,
      });
      await this.audit.record({
        actorId,
        action: "product.created",
        entityType: "product",
        entityId: product.id,
      });
      return product;
    } catch (error) {
      throw mapUniqueSku(error);
    }
  }

  async update(id: string, input: UpdateProductInput, actorId: string): Promise<ProductRow> {
    await this.getById(id);
    if (input.categoryId) {
      await this.assertCategory(input.categoryId);
    }
    try {
      const product = await this.prisma.product.update({
        where: { id },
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
      await this.audit.record({
        actorId,
        action: "product.updated",
        entityType: "product",
        entityId: id,
        metadata: { fields: Object.keys(input) },
      });
      return product;
    } catch (error) {
      throw mapUniqueSku(error);
    }
  }

  async updateStatus(
    id: string,
    input: UpdateProductStatusInput,
    actorId: string,
  ): Promise<ProductRow> {
    await this.getById(id);
    const product = await this.prisma.product.update({
      where: { id },
      data: { isActive: input.isActive },
      select: productSelect,
    });
    await this.audit.record({
      actorId,
      action: input.isActive ? "product.activated" : "product.deactivated",
      entityType: "product",
      entityId: id,
    });
    return product;
  }

  private async assertCategory(categoryId: string): Promise<void> {
    await this.categories.ensureExists(categoryId);
  }
}

function mapUniqueSku(error: unknown): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return new ConflictException("El SKU del producto ya existe");
  }
  return error;
}

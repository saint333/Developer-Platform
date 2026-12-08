import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "../../infrastructure/prisma/generated/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { AuditService } from "../audit";
import type {
  CreateCategoryInput,
  ListCategoriesQuery,
  UpdateCategoryInput,
  UpdateCategoryStatusInput,
} from "./dto/category-input.dto";

const categorySelect = {
  id: true,
  name: true,
  slug: true,
  description: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { products: true } },
} satisfies Prisma.CategorySelect;

export type CategoryRow = Prisma.CategoryGetPayload<{ select: typeof categorySelect }>;

/** Casos de uso de categorías. Las reglas viven aquí, no en el controller. Todo se filtra por organización. */
@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(
    organizationId: string,
    query: ListCategoriesQuery,
  ): Promise<{ items: CategoryRow[]; total: number }> {
    const where: Prisma.CategoryWhereInput = {
      organizationId,
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: "insensitive" } },
              { slug: { contains: query.search, mode: "insensitive" } },
            ],
          }
        : {}),
      ...(query.isActive === undefined ? {} : { isActive: query.isActive }),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.category.findMany({
        where,
        select: categorySelect,
        orderBy: { name: "asc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.category.count({ where }),
    ]);
    return { items, total };
  }

  async getById(organizationId: string, id: string): Promise<CategoryRow> {
    const category = await this.prisma.category.findFirst({
      where: { id, organizationId },
      select: categorySelect,
    });
    if (!category) {
      throw new NotFoundException("Categoría no encontrada");
    }
    return category;
  }

  /** Comprobación pública para que otros módulos validen una categoría sin leer su tabla. */
  async ensureExists(organizationId: string, id: string): Promise<void> {
    const category = await this.prisma.category.findFirst({
      where: { id, organizationId },
      select: { id: true },
    });
    if (!category) {
      throw new NotFoundException("Categoría no encontrada");
    }
  }

  async create(
    organizationId: string,
    input: CreateCategoryInput,
    actorId: string,
  ): Promise<CategoryRow> {
    const slug = input.slug ?? slugify(input.name);
    if (!slug) {
      throw new ConflictException("No se pudo generar un slug a partir del nombre");
    }
    try {
      const category = await this.prisma.category.create({
        data: {
          organizationId,
          name: input.name,
          slug,
          description: input.description ?? null,
        },
        select: categorySelect,
      });
      await this.audit.record({
        actorId,
        organizationId,
        action: "category.created",
        entityType: "category",
        entityId: category.id,
      });
      return category;
    } catch (error) {
      throw mapUniqueSlug(error);
    }
  }

  async update(
    organizationId: string,
    id: string,
    input: UpdateCategoryInput,
    actorId: string,
  ): Promise<CategoryRow> {
    await this.getById(organizationId, id);
    try {
      const category = await this.prisma.category.update({
        where: { id, organizationId },
        data: {
          name: input.name,
          slug: input.slug,
          description: input.description,
        },
        select: categorySelect,
      });
      await this.audit.record({
        actorId,
        organizationId,
        action: "category.updated",
        entityType: "category",
        entityId: id,
        metadata: { fields: Object.keys(input) },
      });
      return category;
    } catch (error) {
      throw mapUniqueSlug(error);
    }
  }

  async updateStatus(
    organizationId: string,
    id: string,
    input: UpdateCategoryStatusInput,
    actorId: string,
  ): Promise<CategoryRow> {
    await this.getById(organizationId, id);
    const category = await this.prisma.category.update({
      where: { id, organizationId },
      data: { isActive: input.isActive },
      select: categorySelect,
    });
    await this.audit.record({
      actorId,
      organizationId,
      action: input.isActive ? "category.activated" : "category.deactivated",
      entityType: "category",
      entityId: id,
    });
    return category;
  }
}

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function mapUniqueSlug(error: unknown): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return new ConflictException("El slug de la categoría ya existe");
  }
  return error;
}

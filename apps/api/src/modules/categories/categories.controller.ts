import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { RequirePermissions } from "../../common/decorators/require-permissions.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { ApiPaginationQuery } from "../../common/decorators/api-pagination-query.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import type { AuthenticatedUser } from "../auth/infrastructure/jwt.strategy";
import {
  CreateCategoryDto,
  UpdateCategoryDto,
  UpdateCategoryStatusDto,
  createCategorySchema,
  listCategoriesQuerySchema,
  updateCategorySchema,
  updateCategoryStatusSchema,
  type CreateCategoryInput,
  type ListCategoriesQuery,
  type UpdateCategoryInput,
  type UpdateCategoryStatusInput,
} from "./dto/category-input.dto";
import { CategoryResponseDto, PaginatedCategoriesDto } from "./dto/category-response.dto";
import { CategoriesService, type CategoryRow } from "./categories.service";

@ApiTags("categories")
@ApiBearerAuth()
@Controller("categories")
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  @RequirePermissions("categories.read")
  @ApiPaginationQuery()
  @ApiQuery({ name: "search", required: false, schema: { type: "string", maxLength: 120 } })
  @ApiQuery({ name: "isActive", required: false, schema: { type: "string", enum: ["true", "false"] } })
  @ApiOkResponse({ type: PaginatedCategoriesDto })
  @ApiForbiddenResponse({ description: "Falta el permiso categories.read" })
  @ApiUnauthorizedResponse({ description: "Token ausente o no válido" })
  async list(
    @CurrentUser() actor: AuthenticatedUser,
    @Query(new ZodValidationPipe(listCategoriesQuerySchema)) query: ListCategoriesQuery,
  ): Promise<PaginatedCategoriesDto> {
    const result = await this.categories.list(actor.organizationId, query);
    return Object.assign(new PaginatedCategoriesDto(), {
      items: result.items.map(toDto),
      total: result.total,
      page: query.page,
      pageSize: query.pageSize,
    });
  }

  @Get(":id")
  @RequirePermissions("categories.read")
  @ApiOkResponse({ type: CategoryResponseDto })
  @ApiNotFoundResponse({ description: "Categoría no encontrada" })
  async get(@CurrentUser() actor: AuthenticatedUser, @Param("id") id: string): Promise<CategoryResponseDto> {
    return toDto(await this.categories.getById(actor.organizationId, id));
  }

  @Post()
  @RequirePermissions("categories.create")
  @ApiBody({ type: CreateCategoryDto })
  @ApiCreatedResponse({ type: CategoryResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso categories.create" })
  async create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(createCategorySchema)) body: CreateCategoryInput,
  ): Promise<CategoryResponseDto> {
    return toDto(await this.categories.create(actor.organizationId, body, actor.id));
  }

  @Patch(":id")
  @RequirePermissions("categories.update")
  @ApiBody({ type: UpdateCategoryDto })
  @ApiOkResponse({ type: CategoryResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso categories.update" })
  async update(
    @Param("id") id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateCategorySchema)) body: UpdateCategoryInput,
  ): Promise<CategoryResponseDto> {
    return toDto(await this.categories.update(actor.organizationId, id, body, actor.id));
  }

  @Patch(":id/status")
  @RequirePermissions("categories.update")
  @ApiBody({ type: UpdateCategoryStatusDto })
  @ApiOkResponse({ type: CategoryResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso categories.update" })
  async updateStatus(
    @Param("id") id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateCategoryStatusSchema)) body: UpdateCategoryStatusInput,
  ): Promise<CategoryResponseDto> {
    return toDto(await this.categories.updateStatus(actor.organizationId, id, body, actor.id));
  }
}

function toDto(row: CategoryRow): CategoryResponseDto {
  return Object.assign(new CategoryResponseDto(), {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    isActive: row.isActive,
    productCount: row._count.products,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  });
}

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
  CreateProductDto,
  UpdateProductDto,
  UpdateProductStatusDto,
  createProductSchema,
  listProductsQuerySchema,
  updateProductSchema,
  updateProductStatusSchema,
  type CreateProductInput,
  type ListProductsQuery,
  type UpdateProductInput,
  type UpdateProductStatusInput,
} from "./dto/product-input.dto";
import { PaginatedProductsDto, ProductResponseDto } from "./dto/product-response.dto";
import { ProductsService, type ProductRow } from "./products.service";

@ApiTags("products")
@ApiBearerAuth()
@Controller("products")
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  @RequirePermissions("products.read")
  @ApiPaginationQuery()
  @ApiQuery({ name: "search", required: false, schema: { type: "string", maxLength: 160 } })
  @ApiQuery({ name: "categoryId", required: false, schema: { type: "string", format: "uuid" } })
  @ApiQuery({ name: "isActive", required: false, schema: { type: "string", enum: ["true", "false"] } })
  @ApiOkResponse({ type: PaginatedProductsDto })
  @ApiForbiddenResponse({ description: "Falta el permiso products.read" })
  @ApiUnauthorizedResponse({ description: "Token ausente o no válido" })
  async list(
    @CurrentUser() actor: AuthenticatedUser,
    @Query(new ZodValidationPipe(listProductsQuerySchema)) query: ListProductsQuery,
  ): Promise<PaginatedProductsDto> {
    const result = await this.products.list(actor.organizationId, query);
    return Object.assign(new PaginatedProductsDto(), {
      items: result.items.map(toDto),
      total: result.total,
      page: query.page,
      pageSize: query.pageSize,
    });
  }

  @Get(":id")
  @RequirePermissions("products.read")
  @ApiOkResponse({ type: ProductResponseDto })
  @ApiNotFoundResponse({ description: "Producto no encontrado" })
  async get(@CurrentUser() actor: AuthenticatedUser, @Param("id") id: string): Promise<ProductResponseDto> {
    return toDto(await this.products.getById(actor.organizationId, id));
  }

  @Post()
  @RequirePermissions("products.create")
  @ApiBody({ type: CreateProductDto })
  @ApiCreatedResponse({ type: ProductResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso products.create" })
  async create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(createProductSchema)) body: CreateProductInput,
  ): Promise<ProductResponseDto> {
    return toDto(await this.products.create(actor.organizationId, body, actor.id));
  }

  @Patch(":id")
  @RequirePermissions("products.update")
  @ApiBody({ type: UpdateProductDto })
  @ApiOkResponse({ type: ProductResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso products.update" })
  async update(
    @Param("id") id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateProductSchema)) body: UpdateProductInput,
  ): Promise<ProductResponseDto> {
    return toDto(await this.products.update(actor.organizationId, id, body, actor.id));
  }

  @Patch(":id/status")
  @RequirePermissions("products.update")
  @ApiBody({ type: UpdateProductStatusDto })
  @ApiOkResponse({ type: ProductResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso products.update" })
  async updateStatus(
    @Param("id") id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateProductStatusSchema)) body: UpdateProductStatusInput,
  ): Promise<ProductResponseDto> {
    return toDto(await this.products.updateStatus(actor.organizationId, id, body, actor.id));
  }
}

function toDto(row: ProductRow): ProductResponseDto {
  return Object.assign(new ProductResponseDto(), {
    id: row.id,
    sku: row.sku,
    name: row.name,
    description: row.description,
    price: row.price.toFixed(2),
    cost: row.cost?.toFixed(2) ?? null,
    isActive: row.isActive,
    category: row.category,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  });
}

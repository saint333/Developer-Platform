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
  CreateVariantDto,
  UpdateVariantDto,
  UpdateVariantStatusDto,
  createVariantSchema,
  listVariantsQuerySchema,
  updateVariantSchema,
  updateVariantStatusSchema,
  type CreateVariantInput,
  type ListVariantsQuery,
  type UpdateVariantInput,
  type UpdateVariantStatusInput,
} from "./dto/variant-input.dto";
import { PaginatedVariantsDto, VariantResponseDto } from "./dto/variant-response.dto";
import { VariantsService, type VariantRow } from "./variants.service";

@ApiTags("variants")
@ApiBearerAuth()
@Controller("variants")
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class VariantsController {
  constructor(private readonly variants: VariantsService) {}

  @Get()
  @RequirePermissions("variants.read")
  @ApiPaginationQuery()
  @ApiQuery({ name: "productId", required: false, schema: { type: "string", format: "uuid" } })
  @ApiQuery({ name: "isActive", required: false, schema: { type: "string", enum: ["true", "false"] } })
  @ApiOkResponse({ type: PaginatedVariantsDto })
  @ApiForbiddenResponse({ description: "Falta el permiso variants.read" })
  @ApiUnauthorizedResponse({ description: "Token ausente o no válido" })
  async list(
    @CurrentUser() actor: AuthenticatedUser,
    @Query(new ZodValidationPipe(listVariantsQuerySchema)) query: ListVariantsQuery,
  ): Promise<PaginatedVariantsDto> {
    const result = await this.variants.list(actor.organizationId, query);
    return Object.assign(new PaginatedVariantsDto(), {
      items: result.items.map(toDto),
      total: result.total,
      page: query.page,
      pageSize: query.pageSize,
    });
  }

  @Get(":id")
  @RequirePermissions("variants.read")
  @ApiOkResponse({ type: VariantResponseDto })
  @ApiNotFoundResponse({ description: "Variante no encontrada" })
  async get(@CurrentUser() actor: AuthenticatedUser, @Param("id") id: string): Promise<VariantResponseDto> {
    return toDto(await this.variants.getById(actor.organizationId, id));
  }

  @Post()
  @RequirePermissions("variants.create")
  @ApiBody({ type: CreateVariantDto })
  @ApiCreatedResponse({ type: VariantResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso variants.create" })
  async create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(createVariantSchema)) body: CreateVariantInput,
  ): Promise<VariantResponseDto> {
    return toDto(await this.variants.create(actor.organizationId, body, actor.id));
  }

  @Patch(":id")
  @RequirePermissions("variants.update")
  @ApiBody({ type: UpdateVariantDto })
  @ApiOkResponse({ type: VariantResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso variants.update" })
  async update(
    @Param("id") id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateVariantSchema)) body: UpdateVariantInput,
  ): Promise<VariantResponseDto> {
    return toDto(await this.variants.update(actor.organizationId, id, body, actor.id));
  }

  @Patch(":id/status")
  @RequirePermissions("variants.update")
  @ApiBody({ type: UpdateVariantStatusDto })
  @ApiOkResponse({ type: VariantResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso variants.update" })
  async updateStatus(
    @Param("id") id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateVariantStatusSchema)) body: UpdateVariantStatusInput,
  ): Promise<VariantResponseDto> {
    return toDto(await this.variants.updateStatus(actor.organizationId, id, body, actor.id));
  }
}

function toDto(row: VariantRow): VariantResponseDto {
  return Object.assign(new VariantResponseDto(), {
    id: row.id,
    productId: row.productId,
    sku: row.sku,
    name: row.name,
    price: row.price?.toFixed(2) ?? null,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  });
}

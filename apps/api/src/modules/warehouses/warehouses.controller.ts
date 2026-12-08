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
  CreateWarehouseDto,
  UpdateWarehouseDto,
  UpdateWarehouseStatusDto,
  createWarehouseSchema,
  listWarehousesQuerySchema,
  updateWarehouseSchema,
  updateWarehouseStatusSchema,
  type CreateWarehouseInput,
  type ListWarehousesQuery,
  type UpdateWarehouseInput,
  type UpdateWarehouseStatusInput,
} from "./dto/warehouse-input.dto";
import { PaginatedWarehousesDto, WarehouseResponseDto } from "./dto/warehouse-response.dto";
import { WarehousesService, type WarehouseRow } from "./warehouses.service";

@ApiTags("warehouses")
@ApiBearerAuth()
@Controller("warehouses")
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class WarehousesController {
  constructor(private readonly warehouses: WarehousesService) {}

  @Get()
  @RequirePermissions("warehouses.read")
  @ApiPaginationQuery()
  @ApiQuery({ name: "search", required: false, schema: { type: "string", maxLength: 120 } })
  @ApiQuery({ name: "isActive", required: false, schema: { type: "string", enum: ["true", "false"] } })
  @ApiOkResponse({ type: PaginatedWarehousesDto })
  @ApiForbiddenResponse({ description: "Falta el permiso warehouses.read" })
  @ApiUnauthorizedResponse({ description: "Token ausente o no válido" })
  async list(
    @CurrentUser() actor: AuthenticatedUser,
    @Query(new ZodValidationPipe(listWarehousesQuerySchema)) query: ListWarehousesQuery,
  ): Promise<PaginatedWarehousesDto> {
    const result = await this.warehouses.list(actor.organizationId, query);
    return Object.assign(new PaginatedWarehousesDto(), {
      items: result.items.map(toDto),
      total: result.total,
      page: query.page,
      pageSize: query.pageSize,
    });
  }

  @Get(":id")
  @RequirePermissions("warehouses.read")
  @ApiOkResponse({ type: WarehouseResponseDto })
  @ApiNotFoundResponse({ description: "Almacén no encontrado" })
  async get(@CurrentUser() actor: AuthenticatedUser, @Param("id") id: string): Promise<WarehouseResponseDto> {
    return toDto(await this.warehouses.getById(actor.organizationId, id));
  }

  @Post()
  @RequirePermissions("warehouses.create")
  @ApiBody({ type: CreateWarehouseDto })
  @ApiCreatedResponse({ type: WarehouseResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso warehouses.create" })
  async create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(createWarehouseSchema)) body: CreateWarehouseInput,
  ): Promise<WarehouseResponseDto> {
    return toDto(await this.warehouses.create(actor.organizationId, body, actor.id));
  }

  @Patch(":id")
  @RequirePermissions("warehouses.update")
  @ApiBody({ type: UpdateWarehouseDto })
  @ApiOkResponse({ type: WarehouseResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso warehouses.update" })
  async update(
    @Param("id") id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateWarehouseSchema)) body: UpdateWarehouseInput,
  ): Promise<WarehouseResponseDto> {
    return toDto(await this.warehouses.update(actor.organizationId, id, body, actor.id));
  }

  @Patch(":id/status")
  @RequirePermissions("warehouses.update")
  @ApiBody({ type: UpdateWarehouseStatusDto })
  @ApiOkResponse({ type: WarehouseResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso warehouses.update" })
  async updateStatus(
    @Param("id") id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateWarehouseStatusSchema)) body: UpdateWarehouseStatusInput,
  ): Promise<WarehouseResponseDto> {
    return toDto(await this.warehouses.updateStatus(actor.organizationId, id, body, actor.id));
  }
}

function toDto(row: WarehouseRow): WarehouseResponseDto {
  return Object.assign(new WarehouseResponseDto(), {
    id: row.id,
    code: row.code,
    name: row.name,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  });
}

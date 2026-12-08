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
  CreateSupplierDto,
  UpdateSupplierDto,
  UpdateSupplierStatusDto,
  createSupplierSchema,
  listSuppliersQuerySchema,
  updateSupplierSchema,
  updateSupplierStatusSchema,
  type CreateSupplierInput,
  type ListSuppliersQuery,
  type UpdateSupplierInput,
  type UpdateSupplierStatusInput,
} from "./dto/supplier-input.dto";
import { SupplierResponseDto, PaginatedSuppliersDto } from "./dto/supplier-response.dto";
import { SuppliersService, type SupplierRow } from "./suppliers.service";

@ApiTags("suppliers")
@ApiBearerAuth()
@Controller("suppliers")
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class SuppliersController {
  constructor(private readonly suppliers: SuppliersService) {}

  @Get()
  @RequirePermissions("suppliers.read")
  @ApiPaginationQuery()
  @ApiQuery({ name: "search", required: false, description: "Nombre, código o documento fiscal" })
  @ApiQuery({ name: "isActive", required: false, schema: { type: "string", enum: ["true", "false"] } })
  @ApiOkResponse({ type: PaginatedSuppliersDto })
  @ApiForbiddenResponse({ description: "Falta el permiso suppliers.read" })
  @ApiUnauthorizedResponse({ description: "Token ausente o no válido" })
  async list(
    @CurrentUser() actor: AuthenticatedUser,
    @Query(new ZodValidationPipe(listSuppliersQuerySchema)) query: ListSuppliersQuery,
  ): Promise<PaginatedSuppliersDto> {
    const result = await this.suppliers.list(actor.organizationId, query);
    return Object.assign(new PaginatedSuppliersDto(), {
      items: result.items.map(toDto),
      total: result.total,
      page: query.page,
      pageSize: query.pageSize,
    });
  }

  @Get(":id")
  @RequirePermissions("suppliers.read")
  @ApiOkResponse({ type: SupplierResponseDto })
  @ApiNotFoundResponse({ description: "Proveedor no encontrado" })
  async get(
    @CurrentUser() actor: AuthenticatedUser,
    @Param("id") id: string,
  ): Promise<SupplierResponseDto> {
    return toDto(await this.suppliers.getById(actor.organizationId, id));
  }

  @Post()
  @RequirePermissions("suppliers.create")
  @ApiBody({ type: CreateSupplierDto })
  @ApiCreatedResponse({ type: SupplierResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso suppliers.create" })
  async create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(createSupplierSchema)) body: CreateSupplierInput,
  ): Promise<SupplierResponseDto> {
    return toDto(await this.suppliers.create(actor.organizationId, body, actor.id));
  }

  @Patch(":id")
  @RequirePermissions("suppliers.update")
  @ApiBody({ type: UpdateSupplierDto })
  @ApiOkResponse({ type: SupplierResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso suppliers.update" })
  async update(
    @Param("id") id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateSupplierSchema)) body: UpdateSupplierInput,
  ): Promise<SupplierResponseDto> {
    return toDto(await this.suppliers.update(actor.organizationId, id, body, actor.id));
  }

  @Patch(":id/status")
  @RequirePermissions("suppliers.update")
  @ApiBody({ type: UpdateSupplierStatusDto })
  @ApiOkResponse({ type: SupplierResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso suppliers.update" })
  async updateStatus(
    @Param("id") id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateSupplierStatusSchema)) body: UpdateSupplierStatusInput,
  ): Promise<SupplierResponseDto> {
    return toDto(await this.suppliers.updateStatus(actor.organizationId, id, body, actor.id));
  }
}

function toDto(row: SupplierRow): SupplierResponseDto {
  return Object.assign(new SupplierResponseDto(), {
    id: row.id,
    code: row.code,
    name: row.name,
    taxId: row.taxId,
    contactName: row.contactName,
    email: row.email,
    phone: row.phone,
    address: row.address,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  });
}

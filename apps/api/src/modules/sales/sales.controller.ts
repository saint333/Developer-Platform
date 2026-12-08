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
import { Prisma } from "../../infrastructure/prisma/generated/client";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { RequirePermissions } from "../../common/decorators/require-permissions.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { ApiPaginationQuery } from "../../common/decorators/api-pagination-query.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import type { AuthenticatedUser } from "../auth/infrastructure/jwt.strategy";
import {
  CreateSaleDto,
  UpdateSaleDto,
  createSaleSchema,
  listSalesQuerySchema,
  saleStatuses,
  updateSaleSchema,
  type CreateSaleInput,
  type ListSalesQuery,
  type UpdateSaleInput,
} from "./dto/sale-input.dto";
import { PaginatedSalesDto, SaleResponseDto } from "./dto/sale-response.dto";
import { SalesService, type SaleRow } from "./sales.service";

@ApiTags("sales")
@ApiBearerAuth()
@Controller("sales")
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class SalesController {
  constructor(private readonly sales: SalesService) {}

  @Get()
  @RequirePermissions("sales.read")
  @ApiPaginationQuery()
  @ApiQuery({ name: "status", required: false, enum: saleStatuses })
  @ApiQuery({ name: "customerId", required: false, format: "uuid" })
  @ApiOkResponse({ type: PaginatedSalesDto })
  @ApiForbiddenResponse({ description: "Falta el permiso sales.read" })
  @ApiUnauthorizedResponse({ description: "Token ausente o no válido" })
  async list(
    @CurrentUser() actor: AuthenticatedUser,
    @Query(new ZodValidationPipe(listSalesQuerySchema)) query: ListSalesQuery,
  ): Promise<PaginatedSalesDto> {
    const result = await this.sales.list(actor.organizationId, query);
    return Object.assign(new PaginatedSalesDto(), {
      items: result.items.map(toDto),
      total: result.total,
      page: query.page,
      pageSize: query.pageSize,
    });
  }

  @Get(":id")
  @RequirePermissions("sales.read")
  @ApiOkResponse({ type: SaleResponseDto })
  @ApiNotFoundResponse({ description: "Venta no encontrada" })
  async get(
    @CurrentUser() actor: AuthenticatedUser,
    @Param("id") id: string,
  ): Promise<SaleResponseDto> {
    return toDto(await this.sales.getById(actor.organizationId, id));
  }

  @Post()
  @RequirePermissions("sales.create")
  @ApiBody({ type: CreateSaleDto })
  @ApiCreatedResponse({ type: SaleResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso sales.create" })
  async create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(createSaleSchema)) body: CreateSaleInput,
  ): Promise<SaleResponseDto> {
    return toDto(await this.sales.create(actor.organizationId, body, actor.id));
  }

  @Patch(":id")
  @RequirePermissions("sales.update")
  @ApiBody({ type: UpdateSaleDto })
  @ApiOkResponse({ type: SaleResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso sales.update" })
  async update(
    @Param("id") id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateSaleSchema)) body: UpdateSaleInput,
  ): Promise<SaleResponseDto> {
    return toDto(await this.sales.update(actor.organizationId, id, body, actor.id));
  }

  @Post(":id/confirm")
  @RequirePermissions("sales.confirm")
  @ApiOkResponse({ type: SaleResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso sales.confirm" })
  async confirm(
    @Param("id") id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<SaleResponseDto> {
    return toDto(await this.sales.confirm(actor.organizationId, id, actor.id));
  }

  @Post(":id/cancel")
  @RequirePermissions("sales.update")
  @ApiOkResponse({ type: SaleResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso sales.update" })
  async cancel(
    @Param("id") id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<SaleResponseDto> {
    return toDto(await this.sales.cancel(actor.organizationId, id, actor.id));
  }
}

function toDto(row: SaleRow): SaleResponseDto {
  const total = row.lines.reduce(
    (sum, line) => sum.plus(line.unitPrice.mul(line.quantity)),
    new Prisma.Decimal(0),
  );
  return Object.assign(new SaleResponseDto(), {
    id: row.id,
    number: row.number,
    status: row.status,
    customer: row.customer,
    warehouse: row.warehouse,
    notes: row.notes,
    lines: row.lines.map((line) => ({
      id: line.id,
      productId: line.productId,
      sku: line.product.sku,
      name: line.product.name,
      quantity: line.quantity,
      unitPrice: line.unitPrice.toFixed(2),
      lineTotal: line.unitPrice.mul(line.quantity).toFixed(2),
    })),
    total: total.toFixed(2),
    confirmedAt: row.confirmedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  });
}

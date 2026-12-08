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
  CreatePurchaseDto,
  UpdatePurchaseDto,
  createPurchaseSchema,
  listPurchasesQuerySchema,
  purchaseStatuses,
  updatePurchaseSchema,
  type CreatePurchaseInput,
  type ListPurchasesQuery,
  type UpdatePurchaseInput,
} from "./dto/purchase-input.dto";
import { PaginatedPurchasesDto, PurchaseResponseDto } from "./dto/purchase-response.dto";
import { PurchasesService, type PurchaseRow } from "./purchases.service";

@ApiTags("purchases")
@ApiBearerAuth()
@Controller("purchases")
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class PurchasesController {
  constructor(private readonly purchases: PurchasesService) {}

  @Get()
  @RequirePermissions("purchases.read")
  @ApiPaginationQuery()
  @ApiQuery({ name: "status", required: false, enum: purchaseStatuses })
  @ApiQuery({ name: "supplierId", required: false, format: "uuid" })
  @ApiOkResponse({ type: PaginatedPurchasesDto })
  @ApiForbiddenResponse({ description: "Falta el permiso purchases.read" })
  @ApiUnauthorizedResponse({ description: "Token ausente o no válido" })
  async list(
    @CurrentUser() actor: AuthenticatedUser,
    @Query(new ZodValidationPipe(listPurchasesQuerySchema)) query: ListPurchasesQuery,
  ): Promise<PaginatedPurchasesDto> {
    const result = await this.purchases.list(actor.organizationId, query);
    return Object.assign(new PaginatedPurchasesDto(), {
      items: result.items.map(toDto),
      total: result.total,
      page: query.page,
      pageSize: query.pageSize,
    });
  }

  @Get(":id")
  @RequirePermissions("purchases.read")
  @ApiOkResponse({ type: PurchaseResponseDto })
  @ApiNotFoundResponse({ description: "Compra no encontrada" })
  async get(
    @CurrentUser() actor: AuthenticatedUser,
    @Param("id") id: string,
  ): Promise<PurchaseResponseDto> {
    return toDto(await this.purchases.getById(actor.organizationId, id));
  }

  @Post()
  @RequirePermissions("purchases.create")
  @ApiBody({ type: CreatePurchaseDto })
  @ApiCreatedResponse({ type: PurchaseResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso purchases.create" })
  async create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(createPurchaseSchema)) body: CreatePurchaseInput,
  ): Promise<PurchaseResponseDto> {
    return toDto(await this.purchases.create(actor.organizationId, body, actor.id));
  }

  @Patch(":id")
  @RequirePermissions("purchases.update")
  @ApiBody({ type: UpdatePurchaseDto })
  @ApiOkResponse({ type: PurchaseResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso purchases.update" })
  async update(
    @Param("id") id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(updatePurchaseSchema)) body: UpdatePurchaseInput,
  ): Promise<PurchaseResponseDto> {
    return toDto(await this.purchases.update(actor.organizationId, id, body, actor.id));
  }

  @Post(":id/receive")
  @RequirePermissions("purchases.receive")
  @ApiOkResponse({ type: PurchaseResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso purchases.receive" })
  async receive(
    @Param("id") id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PurchaseResponseDto> {
    return toDto(await this.purchases.receive(actor.organizationId, id, actor.id));
  }

  @Post(":id/cancel")
  @RequirePermissions("purchases.update")
  @ApiOkResponse({ type: PurchaseResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso purchases.update" })
  async cancel(
    @Param("id") id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PurchaseResponseDto> {
    return toDto(await this.purchases.cancel(actor.organizationId, id, actor.id));
  }
}

function toDto(row: PurchaseRow): PurchaseResponseDto {
  const total = row.lines.reduce(
    (sum, line) => sum.plus(line.unitCost.mul(line.quantity)),
    new Prisma.Decimal(0),
  );
  return Object.assign(new PurchaseResponseDto(), {
    id: row.id,
    number: row.number,
    status: row.status,
    supplier: row.supplier,
    warehouse: row.warehouse,
    notes: row.notes,
    lines: row.lines.map((line) => ({
      id: line.id,
      productId: line.productId,
      sku: line.product.sku,
      name: line.product.name,
      quantity: line.quantity,
      unitCost: line.unitCost.toFixed(2),
      lineTotal: line.unitCost.mul(line.quantity).toFixed(2),
    })),
    total: total.toFixed(2),
    receivedAt: row.receivedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  });
}

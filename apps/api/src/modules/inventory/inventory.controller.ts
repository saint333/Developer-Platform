import { Body, Controller, Get, Post, Query, UseGuards } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiForbiddenResponse,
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
  CreateMovementDto,
  createMovementSchema,
  listMovementsQuerySchema,
  stockQuerySchema,
  type CreateMovementInput,
  type ListMovementsQuery,
  type StockQuery,
} from "./dto/movement-input.dto";
import {
  MovementResponseDto,
  PaginatedMovementsDto,
  StockResponseDto,
} from "./dto/inventory-response.dto";
import { InventoryService, type MovementRow } from "./inventory.service";

@ApiTags("inventory")
@ApiBearerAuth()
@Controller("inventory")
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get("movements")
  @RequirePermissions("inventory.read")
  @ApiPaginationQuery()
  @ApiQuery({ name: "productId", required: false, schema: { type: "string", format: "uuid" } })
  @ApiQuery({ name: "warehouseId", required: false, schema: { type: "string", format: "uuid" } })
  @ApiOkResponse({ type: PaginatedMovementsDto })
  @ApiForbiddenResponse({ description: "Falta el permiso inventory.read" })
  @ApiUnauthorizedResponse({ description: "Token ausente o no válido" })
  async listMovements(
    @CurrentUser() actor: AuthenticatedUser,
    @Query(new ZodValidationPipe(listMovementsQuerySchema)) query: ListMovementsQuery,
  ): Promise<PaginatedMovementsDto> {
    const result = await this.inventory.listMovements(actor.organizationId, query);
    return Object.assign(new PaginatedMovementsDto(), {
      items: result.items.map(toMovementDto),
      total: result.total,
      page: query.page,
      pageSize: query.pageSize,
    });
  }

  @Get("stock")
  @RequirePermissions("inventory.read")
  @ApiQuery({ name: "productId", required: false, schema: { type: "string", format: "uuid" } })
  @ApiQuery({ name: "warehouseId", required: false, schema: { type: "string", format: "uuid" } })
  @ApiOkResponse({ type: [StockResponseDto] })
  @ApiForbiddenResponse({ description: "Falta el permiso inventory.read" })
  async stock(
    @CurrentUser() actor: AuthenticatedUser,
    @Query(new ZodValidationPipe(stockQuerySchema)) query: StockQuery,
  ): Promise<StockResponseDto[]> {
    return this.inventory.getStock(actor.organizationId, query);
  }

  @Post("movements")
  @RequirePermissions("inventory.create_movement")
  @ApiBody({ type: CreateMovementDto })
  @ApiCreatedResponse({ type: MovementResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso inventory.create_movement" })
  async createMovement(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(createMovementSchema)) body: CreateMovementInput,
  ): Promise<MovementResponseDto> {
    return toMovementDto(
      await this.inventory.createMovement(actor.organizationId, body, actor.id),
    );
  }
}

function toMovementDto(row: MovementRow): MovementResponseDto {
  return Object.assign(new MovementResponseDto(), {
    id: row.id,
    productId: row.productId,
    warehouseId: row.warehouseId,
    type: row.type,
    quantity: row.quantity,
    reason: row.reason,
    actorId: row.actorId,
    createdAt: row.createdAt.toISOString(),
  });
}

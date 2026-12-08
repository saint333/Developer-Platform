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
  CreateCustomerDto,
  UpdateCustomerDto,
  UpdateCustomerStatusDto,
  createCustomerSchema,
  listCustomersQuerySchema,
  updateCustomerSchema,
  updateCustomerStatusSchema,
  type CreateCustomerInput,
  type ListCustomersQuery,
  type UpdateCustomerInput,
  type UpdateCustomerStatusInput,
} from "./dto/customer-input.dto";
import { CustomerResponseDto, PaginatedCustomersDto } from "./dto/customer-response.dto";
import { CustomersService, type CustomerRow } from "./customers.service";

@ApiTags("customers")
@ApiBearerAuth()
@Controller("customers")
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Get()
  @RequirePermissions("customers.read")
  @ApiPaginationQuery()
  @ApiQuery({ name: "search", required: false, description: "Nombre, código o documento fiscal" })
  @ApiQuery({ name: "isActive", required: false, schema: { type: "string", enum: ["true", "false"] } })
  @ApiOkResponse({ type: PaginatedCustomersDto })
  @ApiForbiddenResponse({ description: "Falta el permiso customers.read" })
  @ApiUnauthorizedResponse({ description: "Token ausente o no válido" })
  async list(
    @CurrentUser() actor: AuthenticatedUser,
    @Query(new ZodValidationPipe(listCustomersQuerySchema)) query: ListCustomersQuery,
  ): Promise<PaginatedCustomersDto> {
    const result = await this.customers.list(actor.organizationId, query);
    return Object.assign(new PaginatedCustomersDto(), {
      items: result.items.map(toDto),
      total: result.total,
      page: query.page,
      pageSize: query.pageSize,
    });
  }

  @Get(":id")
  @RequirePermissions("customers.read")
  @ApiOkResponse({ type: CustomerResponseDto })
  @ApiNotFoundResponse({ description: "Cliente no encontrado" })
  async get(
    @CurrentUser() actor: AuthenticatedUser,
    @Param("id") id: string,
  ): Promise<CustomerResponseDto> {
    return toDto(await this.customers.getById(actor.organizationId, id));
  }

  @Post()
  @RequirePermissions("customers.create")
  @ApiBody({ type: CreateCustomerDto })
  @ApiCreatedResponse({ type: CustomerResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso customers.create" })
  async create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(createCustomerSchema)) body: CreateCustomerInput,
  ): Promise<CustomerResponseDto> {
    return toDto(await this.customers.create(actor.organizationId, body, actor.id));
  }

  @Patch(":id")
  @RequirePermissions("customers.update")
  @ApiBody({ type: UpdateCustomerDto })
  @ApiOkResponse({ type: CustomerResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso customers.update" })
  async update(
    @Param("id") id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateCustomerSchema)) body: UpdateCustomerInput,
  ): Promise<CustomerResponseDto> {
    return toDto(await this.customers.update(actor.organizationId, id, body, actor.id));
  }

  @Patch(":id/status")
  @RequirePermissions("customers.update")
  @ApiBody({ type: UpdateCustomerStatusDto })
  @ApiOkResponse({ type: CustomerResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso customers.update" })
  async updateStatus(
    @Param("id") id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateCustomerStatusSchema)) body: UpdateCustomerStatusInput,
  ): Promise<CustomerResponseDto> {
    return toDto(await this.customers.updateStatus(actor.organizationId, id, body, actor.id));
  }
}

function toDto(row: CustomerRow): CustomerResponseDto {
  return Object.assign(new CustomerResponseDto(), {
    id: row.id,
    code: row.code,
    name: row.name,
    taxId: row.taxId,
    email: row.email,
    phone: row.phone,
    address: row.address,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  });
}

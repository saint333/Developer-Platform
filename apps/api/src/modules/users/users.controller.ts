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
  CreateUserDto,
  UpdateProfileDto,
  UpdateUserDto,
  UpdateUserStatusDto,
  createUserSchema,
  listUsersQuerySchema,
  updateProfileSchema,
  updateUserSchema,
  updateUserStatusSchema,
  type CreateUserInput,
  type ListUsersQuery,
  type UpdateProfileInput,
  type UpdateUserInput,
  type UpdateUserStatusInput,
} from "./dto/user-input.dto";
import { PaginatedUsersDto, UserResponseDto } from "./dto/user-response.dto";
import { UsersService, type UserRow } from "./users.service";

@ApiTags("users")
@ApiBearerAuth()
@Controller("users")
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get("me")
  @ApiOkResponse({ type: UserResponseDto })
  @ApiUnauthorizedResponse({ description: "Token ausente o no válido" })
  async me(@CurrentUser() user: AuthenticatedUser): Promise<UserResponseDto> {
    return toDto(await this.users.getById(user.organizationId, user.id));
  }

  @Patch("me")
  @ApiBody({ type: UpdateProfileDto })
  @ApiOkResponse({ type: UserResponseDto })
  async updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateProfileSchema)) body: UpdateProfileInput,
  ): Promise<UserResponseDto> {
    return toDto(await this.users.updateProfile(user.organizationId, user.id, body));
  }

  @Get()
  @RequirePermissions("users.read")
  @ApiPaginationQuery()
  @ApiQuery({ name: "search", required: false, schema: { type: "string", maxLength: 120 } })
  @ApiOkResponse({ type: PaginatedUsersDto })
  @ApiForbiddenResponse({ description: "Falta el permiso users.read" })
  async list(
    @CurrentUser() actor: AuthenticatedUser,
    @Query(new ZodValidationPipe(listUsersQuerySchema)) query: ListUsersQuery,
  ): Promise<PaginatedUsersDto> {
    const result = await this.users.list(actor.organizationId, query);
    return Object.assign(new PaginatedUsersDto(), {
      items: result.items.map(toDto),
      total: result.total,
      page: query.page,
      pageSize: query.pageSize,
    });
  }

  @Get(":id")
  @RequirePermissions("users.read")
  @ApiOkResponse({ type: UserResponseDto })
  @ApiNotFoundResponse({ description: "Usuario no encontrado" })
  async get(
    @CurrentUser() actor: AuthenticatedUser,
    @Param("id") id: string,
  ): Promise<UserResponseDto> {
    return toDto(await this.users.getById(actor.organizationId, id));
  }

  @Post()
  @RequirePermissions("users.create")
  @ApiBody({ type: CreateUserDto })
  @ApiCreatedResponse({ type: UserResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso users.create" })
  async create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(createUserSchema)) body: CreateUserInput,
  ): Promise<UserResponseDto> {
    return toDto(await this.users.create(actor.organizationId, body, actor.id));
  }

  @Patch(":id")
  @RequirePermissions("users.update")
  @ApiBody({ type: UpdateUserDto })
  @ApiOkResponse({ type: UserResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso users.update" })
  async update(
    @Param("id") id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateUserSchema)) body: UpdateUserInput,
  ): Promise<UserResponseDto> {
    return toDto(await this.users.update(actor.organizationId, id, body, actor.id));
  }

  @Patch(":id/status")
  @RequirePermissions("users.update")
  @ApiBody({ type: UpdateUserStatusDto })
  @ApiOkResponse({ type: UserResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso users.update" })
  async updateStatus(
    @Param("id") id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateUserStatusSchema)) body: UpdateUserStatusInput,
  ): Promise<UserResponseDto> {
    return toDto(await this.users.updateStatus(actor.organizationId, id, body, actor.id));
  }
}

function toDto(row: UserRow): UserResponseDto {
  return Object.assign(new UserResponseDto(), {
    id: row.id,
    email: row.email,
    name: row.name,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
  });
}

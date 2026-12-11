import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Put, UseGuards } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
} from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { RequirePermissions } from "../../common/decorators/require-permissions.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import type { AuthenticatedUser } from "../auth/infrastructure/jwt.strategy";
import {
  CreateRoleDto,
  SetPermissionsDto,
  UpdateRoleDto,
  createRoleSchema,
  setPermissionsSchema,
  updateRoleSchema,
  type CreateRoleInput,
  type SetPermissionsInput,
  type UpdateRoleInput,
} from "./dto/role.dto";
import { RoleResponseDto } from "./dto/role.dto";
import { RolesService, type RoleRow } from "./roles.service";

@ApiTags("roles")
@ApiBearerAuth()
@Controller("roles")
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  @Get()
  @RequirePermissions("roles.read")
  @ApiOkResponse({ type: [RoleResponseDto] })
  @ApiForbiddenResponse({ description: "Falta el permiso roles.read" })
  async list(@CurrentUser() actor: AuthenticatedUser): Promise<RoleResponseDto[]> {
    return (await this.roles.list(actor.organizationId)).map(toDto);
  }

  @Get(":id")
  @RequirePermissions("roles.read")
  @ApiOkResponse({ type: RoleResponseDto })
  @ApiNotFoundResponse({ description: "Rol no encontrado" })
  async get(
    @CurrentUser() actor: AuthenticatedUser,
    @Param("id") id: string,
  ): Promise<RoleResponseDto> {
    return toDto(await this.roles.getById(actor.organizationId, id));
  }

  @Post()
  @RequirePermissions("roles.manage")
  @ApiBody({ type: CreateRoleDto })
  @ApiCreatedResponse({ type: RoleResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso roles.manage" })
  async create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(createRoleSchema)) body: CreateRoleInput,
  ): Promise<RoleResponseDto> {
    return toDto(await this.roles.create(actor.organizationId, body, actor.id, actor.permissions));
  }

  @Patch(":id")
  @RequirePermissions("roles.manage")
  @ApiBody({ type: UpdateRoleDto })
  @ApiOkResponse({ type: RoleResponseDto })
  async update(
    @Param("id") id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateRoleSchema)) body: UpdateRoleInput,
  ): Promise<RoleResponseDto> {
    return toDto(await this.roles.update(actor.organizationId, id, body, actor.id, actor.permissions));
  }

  @Put(":id/permissions")
  @RequirePermissions("roles.manage")
  @ApiBody({ type: SetPermissionsDto })
  @ApiOkResponse({ type: RoleResponseDto })
  async setPermissions(
    @Param("id") id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(setPermissionsSchema)) body: SetPermissionsInput,
  ): Promise<RoleResponseDto> {
    return toDto(
      await this.roles.setPermissions(actor.organizationId, id, body, actor.id, actor.permissions),
    );
  }

  @Post(":id/users/:userId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions("roles.manage")
  @ApiNoContentResponse({ description: "Rol asignado al usuario" })
  async assignToUser(
    @Param("id") id: string,
    @Param("userId") userId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    await this.roles.assignToUser(actor.organizationId, id, userId, actor.id, actor.permissions);
  }

  @Delete(":id/users/:userId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions("roles.manage")
  @ApiNoContentResponse({ description: "Rol retirado del usuario" })
  async removeFromUser(
    @Param("id") id: string,
    @Param("userId") userId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    await this.roles.removeFromUser(actor.organizationId, id, userId, actor.id, actor.permissions);
  }
}

function toDto(row: RoleRow): RoleResponseDto {
  return Object.assign(new RoleResponseDto(), {
    id: row.id,
    name: row.name,
    description: row.description,
    permissionCodes: row.permissions.map((entry) => entry.permission.code),
    userCount: row._count.users,
    isSystem: row.isSystem,
    organizationId: row.organizationId,
    createdAt: row.createdAt.toISOString(),
  });
}

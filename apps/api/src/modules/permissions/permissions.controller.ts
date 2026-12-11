import { Body, Controller, Get, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiCreatedResponse, ApiForbiddenResponse, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { RequirePermissions } from "../../common/decorators/require-permissions.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import type { AuthenticatedUser } from "../auth/infrastructure/jwt.strategy";
import type { Permission } from "../../infrastructure/prisma/generated/client";
import {
  CreatePermissionDto,
  PermissionResponseDto,
  createPermissionSchema,
  type CreatePermissionInput,
} from "./dto/permission.dto";
import { PermissionsService } from "./permissions.service";

@ApiTags("permissions")
@ApiBearerAuth()
@Controller("permissions")
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class PermissionsController {
  constructor(private readonly permissions: PermissionsService) {}

  @Get()
  @RequirePermissions("roles.read")
  @ApiOkResponse({ type: [PermissionResponseDto] })
  @ApiForbiddenResponse({ description: "Falta el permiso roles.read" })
  async list(): Promise<PermissionResponseDto[]> {
    return (await this.permissions.list()).map(toDto);
  }

  @Post()
  @RequirePermissions("permissions.create")
  @ApiBody({ type: CreatePermissionDto })
  @ApiCreatedResponse({ type: PermissionResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso permissions.create" })
  async create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(createPermissionSchema)) body: CreatePermissionInput,
  ): Promise<PermissionResponseDto> {
    return toDto(await this.permissions.create(body, actor.id));
  }
}

function toDto(permission: Permission): PermissionResponseDto {
  return Object.assign(new PermissionResponseDto(), {
    id: permission.id,
    code: permission.code,
    description: permission.description,
  });
}

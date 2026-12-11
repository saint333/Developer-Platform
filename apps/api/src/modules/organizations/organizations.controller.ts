import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RequirePermissions } from "../../common/decorators/require-permissions.decorator";
import { IdentityGuard } from "../../common/guards/identity.guard";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import type { AuthenticatedUser } from "../auth/infrastructure/jwt.strategy";
import type { IdentityUser } from "../auth/infrastructure/identity.strategy";
import {
  AddOrganizationMemberDto,
  CreateOrganizationDto,
  OrganizationMemberResponseDto,
  OrganizationResponseDto,
  UpdateOrganizationDto,
  UpdateOrganizationMemberDto,
  UpdateOrganizationStatusDto,
  addOrganizationMemberSchema,
  createOrganizationSchema,
  updateOrganizationMemberSchema,
  updateOrganizationSchema,
  updateOrganizationStatusSchema,
  type AddOrganizationMemberInput,
  type CreateOrganizationInput,
  type UpdateOrganizationInput,
  type UpdateOrganizationMemberInput,
  type UpdateOrganizationStatusInput,
} from "./dto/organization.dto";
import { OrganizationContextService } from "./organization-context.service";
import {
  OrganizationsService,
  type OrganizationMemberRow,
  type OrganizationRow,
} from "./organizations.service";

/**
 * Descubrimiento (identidad), administración del tenant y administración de plataforma.
 * `context` y `me` no exigen organización resuelta (ADR 027); el resto sí y cada permiso se
 * comprueba en backend.
 */
@ApiTags("organizations")
@ApiBearerAuth()
@Controller("organizations")
export class OrganizationsController {
  constructor(
    private readonly organizations: OrganizationsService,
    private readonly context: OrganizationContextService,
  ) {}

  @Get("context")
  @UseGuards(IdentityGuard)
  @ApiOkResponse({
    description: "Modo de tenancy y si el selector de organización está activo",
    schema: {
      type: "object",
      required: ["tenancyMode", "selectorEnabled"],
      properties: {
        tenancyMode: { type: "string", enum: ["single", "multi"] },
        selectorEnabled: { type: "boolean" },
      },
    },
  })
  @ApiUnauthorizedResponse({ description: "Token ausente o no válido" })
  tenancy(): { tenancyMode: "single" | "multi"; selectorEnabled: boolean } {
    const tenancyMode = this.context.tenancyMode();
    return { tenancyMode, selectorEnabled: tenancyMode === "multi" };
  }

  @Get("me")
  @UseGuards(IdentityGuard)
  @ApiOkResponse({
    description: "Organizaciones activas del usuario autenticado",
    schema: {
      type: "object",
      required: ["items"],
      properties: {
        items: {
          type: "array",
          items: {
            type: "object",
            required: ["id", "name", "slug"],
            properties: {
              id: { type: "string", format: "uuid" },
              name: { type: "string" },
              slug: { type: "string" },
            },
          },
        },
      },
    },
  })
  @ApiUnauthorizedResponse({ description: "Token ausente o no válido" })
  mine(
    @CurrentUser() actor: IdentityUser,
  ): Promise<{ items: { id: string; name: string; slug: string }[] }> {
    return this.context.listMemberships(actor.id).then((items) => ({ items }));
  }

  @Get("current")
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions("organizations.read")
  @ApiOkResponse({ type: OrganizationResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso organizations.read" })
  async current(@CurrentUser() actor: AuthenticatedUser): Promise<OrganizationResponseDto> {
    return toOrganizationDto(await this.organizations.getCurrent(actor.organizationId));
  }

  @Patch("current")
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions("organizations.manage")
  @ApiBody({ type: UpdateOrganizationDto })
  @ApiOkResponse({ type: OrganizationResponseDto })
  @ApiForbiddenResponse({ description: "Falta el permiso organizations.manage" })
  async update(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateOrganizationSchema)) body: UpdateOrganizationInput,
  ): Promise<OrganizationResponseDto> {
    return toOrganizationDto(
      await this.organizations.updateCurrent(actor.organizationId, body, actor.id),
    );
  }

  @Get("current/members")
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions("organizations.read")
  @ApiOkResponse({ type: [OrganizationMemberResponseDto] })
  @ApiForbiddenResponse({ description: "Falta el permiso organizations.read" })
  async members(
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<OrganizationMemberResponseDto[]> {
    return (await this.organizations.listMembers(actor.organizationId)).map(toMemberDto);
  }

  @Post("current/members")
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions("organizations.manage")
  @ApiBody({ type: AddOrganizationMemberDto })
  @ApiCreatedResponse({ type: OrganizationMemberResponseDto })
  @ApiNotFoundResponse({ description: "No existe un usuario activo con ese email" })
  async addMember(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(addOrganizationMemberSchema)) body: AddOrganizationMemberInput,
  ): Promise<OrganizationMemberResponseDto> {
    return toMemberDto(
      await this.organizations.addMember(actor.organizationId, body, actor.id),
    );
  }

  @Patch("current/members/:userId")
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions("organizations.manage")
  @ApiBody({ type: UpdateOrganizationMemberDto })
  @ApiOkResponse({ type: OrganizationMemberResponseDto })
  async updateMember(
    @CurrentUser() actor: AuthenticatedUser,
    @Param("userId") userId: string,
    @Body(new ZodValidationPipe(updateOrganizationMemberSchema))
    body: UpdateOrganizationMemberInput,
  ): Promise<OrganizationMemberResponseDto> {
    return toMemberDto(
      await this.organizations.updateMemberStatus(actor.organizationId, userId, body, actor.id),
    );
  }

  @Delete("current/members/:userId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions("organizations.manage")
  @ApiNoContentResponse({ description: "Miembro retirado y sus roles en la organización eliminados" })
  async removeMember(
    @CurrentUser() actor: AuthenticatedUser,
    @Param("userId") userId: string,
  ): Promise<void> {
    await this.organizations.removeMember(actor.organizationId, userId, actor.id);
  }

  @Get()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions("organizations.admin")
  @ApiOkResponse({ type: [OrganizationResponseDto] })
  @ApiForbiddenResponse({ description: "Falta el permiso de plataforma organizations.admin" })
  async list(): Promise<OrganizationResponseDto[]> {
    return (await this.organizations.listAll()).map(toOrganizationDto);
  }

  @Post()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions("organizations.admin")
  @ApiBody({ type: CreateOrganizationDto })
  @ApiCreatedResponse({ type: OrganizationResponseDto })
  async create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(createOrganizationSchema)) body: CreateOrganizationInput,
  ): Promise<OrganizationResponseDto> {
    return toOrganizationDto(await this.organizations.create(body, actor.id));
  }

  @Patch(":id/status")
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions("organizations.admin")
  @ApiBody({ type: UpdateOrganizationStatusDto })
  @ApiOkResponse({ type: OrganizationResponseDto })
  async setStatus(
    @CurrentUser() actor: AuthenticatedUser,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(updateOrganizationStatusSchema))
    body: UpdateOrganizationStatusInput,
  ): Promise<OrganizationResponseDto> {
    return toOrganizationDto(await this.organizations.setActive(id, body, actor.id));
  }
}

function toOrganizationDto(row: OrganizationRow): OrganizationResponseDto {
  return Object.assign(new OrganizationResponseDto(), {
    id: row.id,
    name: row.name,
    slug: row.slug,
    isActive: row.isActive,
    memberCount: row._count.members,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  });
}

function toMemberDto(row: OrganizationMemberRow): OrganizationMemberResponseDto {
  return Object.assign(new OrganizationMemberResponseDto(), {
    userId: row.user.id,
    email: row.user.email,
    name: row.user.name,
    userActive: row.user.isActive,
    status: row.status,
    roleNames: row.user.roles.map((entry) => entry.role.name),
    joinedAt: row.createdAt.toISOString(),
  });
}

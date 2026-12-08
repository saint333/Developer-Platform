import { Controller, Get, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { IdentityGuard } from "../../common/guards/identity.guard";
import type { IdentityUser } from "../auth/infrastructure/identity.strategy";
import { OrganizationContextService } from "./organization-context.service";

/**
 * Modo de tenancy y organizaciones del usuario; solo lectura, sin datos de otras organizaciones (ADR 026).
 * Estos dos endpoints usan solo identidad: son los que permiten elegir organización, así que no pueden
 * exigir una organización ya resuelta (ADR 027).
 */
@ApiTags("organizations")
@ApiBearerAuth()
@Controller("organizations")
export class OrganizationsController {
  constructor(private readonly organizations: OrganizationContextService) {}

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
  context(): { tenancyMode: "single" | "multi"; selectorEnabled: boolean } {
    const tenancyMode = this.organizations.tenancyMode();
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
    return this.organizations.listMemberships(actor.id).then((items) => ({ items }));
  }
}

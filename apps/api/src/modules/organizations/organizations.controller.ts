import { Controller, Get, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import type { AuthenticatedUser } from "../auth/infrastructure/jwt.strategy";
import { OrganizationContextService } from "./organization-context.service";

/** Modo de tenancy y organizaciones del usuario; solo lectura, sin datos de otras organizaciones (ADR 026). */
@ApiTags("organizations")
@ApiBearerAuth()
@Controller("organizations")
@UseGuards(JwtAuthGuard)
export class OrganizationsController {
  constructor(private readonly organizations: OrganizationContextService) {}

  @Get("context")
  @ApiOkResponse({ description: "Modo de tenancy y si el selector de organización está activo" })
  @ApiUnauthorizedResponse({ description: "Token ausente o no válido" })
  context(): { tenancyMode: "single" | "multi"; selectorEnabled: boolean } {
    const tenancyMode = this.organizations.tenancyMode();
    return { tenancyMode, selectorEnabled: tenancyMode === "multi" };
  }

  @Get("me")
  @ApiOkResponse({ description: "Organizaciones activas del usuario autenticado" })
  @ApiUnauthorizedResponse({ description: "Token ausente o no válido" })
  mine(
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<{ items: { id: string; name: string; slug: string }[] }> {
    return this.organizations.listMemberships(actor.id).then((items) => ({ items }));
  }
}

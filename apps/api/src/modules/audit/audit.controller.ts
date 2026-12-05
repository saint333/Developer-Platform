import { Controller, DefaultValuePipe, Get, ParseIntPipe, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiForbiddenResponse, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { ApiPaginationQuery } from "../../common/decorators/api-pagination-query.decorator";
import { RequirePermissions } from "../../common/decorators/require-permissions.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import type { AuthenticatedUser } from "../auth/infrastructure/jwt.strategy";
import { AuditService } from "./audit.service";

@ApiTags("audit")
@ApiBearerAuth()
@Controller("audit")
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @RequirePermissions("audit.read")
  @ApiPaginationQuery()
  @ApiOkResponse({ description: "Eventos de auditoría paginados, más recientes primero" })
  @ApiForbiddenResponse({ description: "Falta el permiso audit.read" })
  list(
    @CurrentUser() actor: AuthenticatedUser,
    @Query("page", new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query("pageSize", new DefaultValuePipe(20), ParseIntPipe) pageSize: number,
  ) {
    const size = Math.min(Math.max(pageSize, 1), 100);
    return this.audit.list({
      organizationId: actor.organizationId,
      skip: (Math.max(page, 1) - 1) * size,
      take: size,
    });
  }
}

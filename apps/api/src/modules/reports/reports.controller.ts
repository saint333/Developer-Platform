import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { RequirePermissions } from "../../common/decorators/require-permissions.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import type { AuthenticatedUser } from "../auth/infrastructure/jwt.strategy";
import { reportQuerySchema, type ReportQuery } from "./dto/report-query.dto";
import { ReportOverviewDto } from "./dto/report-response.dto";
import { ReportsService } from "./reports.service";

@ApiTags("reports")
@ApiBearerAuth()
@Controller("reports")
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get("overview")
  @RequirePermissions("reports.read")
  @ApiOkResponse({ type: ReportOverviewDto })
  @ApiForbiddenResponse({ description: "Falta el permiso reports.read" })
  @ApiUnauthorizedResponse({ description: "Token ausente o no válido" })
  async overview(
    @CurrentUser() actor: AuthenticatedUser,
    @Query(new ZodValidationPipe(reportQuerySchema)) query: ReportQuery,
  ): Promise<ReportOverviewDto> {
    const overview = await this.reports.overview(actor.organizationId, query);
    return Object.assign(new ReportOverviewDto(), {
      period: {
        from: overview.period.from.toISOString(),
        to: overview.period.to.toISOString(),
      },
      sales: overview.sales,
      purchases: overview.purchases,
      stock: overview.stock,
    });
  }
}

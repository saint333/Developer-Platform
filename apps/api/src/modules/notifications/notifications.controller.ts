import { Controller, DefaultValuePipe, Get, HttpCode, HttpStatus, Param, ParseIntPipe, ParseUUIDPipe, Patch, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiNotFoundResponse, ApiOkResponse, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { AuthenticatedUser } from "../auth/infrastructure/jwt.strategy";
import { NotificationsService } from "./notifications.service";

@ApiTags("notifications")
@ApiBearerAuth()
@Controller("notifications")
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @ApiOkResponse({ description: "Notificaciones del usuario autenticado, más recientes primero" })
  @ApiUnauthorizedResponse({ description: "Token ausente o no válido" })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query("page", new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query("pageSize", new DefaultValuePipe(20), ParseIntPipe) pageSize: number,
  ) {
    const size = Math.min(Math.max(pageSize, 1), 100);
    return this.notifications.listForUser(user.id, { skip: (Math.max(page, 1) - 1) * size, take: size });
  }

  @Patch(":id/read")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOkResponse({ description: "Notificación marcada como leída" })
  @ApiNotFoundResponse({ description: "No existe o pertenece a otro usuario" })
  async markRead(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string): Promise<void> {
    await this.notifications.markRead(user.id, id);
  }
}

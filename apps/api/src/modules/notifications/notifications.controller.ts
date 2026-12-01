import {
  Controller,
  DefaultValuePipe,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { ApiPaginationQuery } from "../../common/decorators/api-pagination-query.decorator";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import type { Notification } from "../../infrastructure/prisma/generated/client";
import type { AuthenticatedUser } from "../auth/infrastructure/jwt.strategy";
import { NotificationResponseDto, UnreadCountDto } from "./dto/notification.dto";
import { NotificationsService } from "./notifications.service";

@ApiTags("notifications")
@ApiBearerAuth()
@Controller("notifications")
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @ApiPaginationQuery()
  @ApiOkResponse({ type: [NotificationResponseDto] })
  @ApiUnauthorizedResponse({ description: "Token ausente o no válido" })
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query("page", new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query("pageSize", new DefaultValuePipe(20), ParseIntPipe) pageSize: number,
  ): Promise<NotificationResponseDto[]> {
    const size = Math.min(Math.max(pageSize, 1), 100);
    const rows = await this.notifications.listForUser(user.id, {
      skip: (Math.max(page, 1) - 1) * size,
      take: size,
    });
    return rows.map(toDto);
  }

  @Get("unread-count")
  @ApiOkResponse({ type: UnreadCountDto })
  async unreadCount(@CurrentUser() user: AuthenticatedUser): Promise<UnreadCountDto> {
    return Object.assign(new UnreadCountDto(), { count: await this.notifications.countUnread(user.id) });
  }

  @Patch("read-all")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: "Todas las notificaciones marcadas como leídas" })
  async markAllRead(@CurrentUser() user: AuthenticatedUser): Promise<void> {
    await this.notifications.markAllRead(user.id);
  }

  @Patch(":id/read")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: "Notificación marcada como leída" })
  @ApiNotFoundResponse({ description: "No existe o pertenece a otro usuario" })
  async markRead(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string): Promise<void> {
    await this.notifications.markRead(user.id, id);
  }
}

function toDto(notification: Notification): NotificationResponseDto {
  return Object.assign(new NotificationResponseDto(), {
    id: notification.id,
    title: notification.title,
    body: notification.body,
    readAt: notification.readAt?.toISOString() ?? null,
    createdAt: notification.createdAt.toISOString(),
  });
}

import { Injectable, NotFoundException } from "@nestjs/common";
import type { Notification } from "../../infrastructure/prisma/generated/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.module";

export interface CreateNotificationInput {
  title: string;
  body: string;
}

/** Notificaciones por usuario. Todas las consultas filtran por `userId` del token (AGENTS §11). */
@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  listForUser(userId: string, params: { skip: number; take: number }): Promise<Notification[]> {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      skip: params.skip,
      take: params.take,
    });
  }

  /** API pública para que otros módulos creen notificaciones sin tocar su tabla. */
  create(userId: string, input: CreateNotificationInput): Promise<Notification> {
    return this.prisma.notification.create({
      data: { userId, title: input.title, body: input.body },
    });
  }

  countUnread(userId: string): Promise<number> {
    return this.prisma.notification.count({ where: { userId, readAt: null } });
  }

  async markAllRead(userId: string): Promise<void> {
    await this.prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: new Date() } });
  }

  async markRead(userId: string, id: string): Promise<void> {
    // updateMany con userId evita revelar si la notificación existe para otro usuario.
    const result = await this.prisma.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: new Date() },
    });
    if (result.count === 0) {
      const exists = await this.prisma.notification.count({ where: { id, userId } });
      if (exists === 0) {
        throw new NotFoundException("Notificación no encontrada");
      }
    }
  }
}

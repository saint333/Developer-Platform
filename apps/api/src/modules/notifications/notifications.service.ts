import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../infrastructure/prisma/prisma.module";

/** Notificaciones por usuario. Todas las consultas filtran por `userId` del token (AGENTS: permisos en backend). */
@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  listForUser(userId: string, params: { skip: number; take: number }) {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      skip: params.skip,
      take: params.take,
    });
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

import { NotFoundException } from "@nestjs/common";
import type { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { NotificationsService } from "./notifications.service";

describe("NotificationsService", () => {
  function build() {
    const prisma = {
      notification: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn().mockImplementation((args: { data: unknown }) =>
          Promise.resolve({ id: "n1", readAt: null, userId: "u1", ...(args.data as object) }),
        ),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const service = new NotificationsService(prisma as unknown as PrismaService);
    return { service, prisma };
  }

  it("lista solo las notificaciones del usuario con paginación", async () => {
    const { service, prisma } = build();
    await service.listForUser("u1", { skip: 20, take: 10 });
    expect(prisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: "u1" }, skip: 20, take: 10 }),
    );
  });

  it("crea la notificación para el usuario indicado", async () => {
    const { service, prisma } = build();
    await service.create("u1", { title: "Stock bajo", body: "Quedan 2 unidades" });
    expect(prisma.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: { userId: "u1", title: "Stock bajo", body: "Quedan 2 unidades" } }),
    );
  });

  it("solo cuenta como no leídas las del usuario", async () => {
    const { service, prisma } = build();
    await service.countUnread("u1");
    expect(prisma.notification.count).toHaveBeenCalledWith({ where: { userId: "u1", readAt: null } });
  });

  it("marca como leída únicamente una notificación propia", async () => {
    const { service, prisma } = build();
    await service.markRead("u1", "n1");
    expect(prisma.notification.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "n1", userId: "u1", readAt: null } }),
    );
  });

  it("no falla al marcar una notificación ya leída", async () => {
    const { service, prisma } = build();
    prisma.notification.updateMany.mockResolvedValue({ count: 0 });
    prisma.notification.count.mockResolvedValue(1);
    await expect(service.markRead("u1", "n1")).resolves.toBeUndefined();
    expect(prisma.notification.count).toHaveBeenCalledWith({ where: { id: "n1", userId: "u1" } });
  });

  it("responde 404 si la notificación es de otro usuario o no existe", async () => {
    const { service, prisma } = build();
    prisma.notification.updateMany.mockResolvedValue({ count: 0 });
    prisma.notification.count.mockResolvedValue(0);
    await expect(service.markRead("u1", "n2")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("marca todas las no leídas del usuario sin tocar las de otros", async () => {
    const { service, prisma } = build();
    await service.markAllRead("u1");
    expect(prisma.notification.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: "u1", readAt: null } }),
    );
  });
});

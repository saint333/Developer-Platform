import { Prisma } from "../../infrastructure/prisma/generated/client";
import type { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { runInTenantScope } from "../../infrastructure/prisma/tenant-context";
import { AuditService } from "./audit.service";

describe("AuditService", () => {
  function build() {
    const prisma = {
      auditLog: {
        create: jest.fn().mockResolvedValue({ id: "a1" }),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
      $transaction: jest.fn().mockResolvedValue([[], 0]),
    };
    const service = new AuditService(prisma as unknown as PrismaService);
    return { service, prisma };
  }

  it("escribe la entrada con los campos normalizados", async () => {
    const { service, prisma } = build();
    await service.record({
      actorId: "u1",
      organizationId: "o1",
      action: "product.created",
      entityType: "product",
      entityId: "p1",
      metadata: { fields: ["name"] },
    });
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorId: "u1",
        organizationId: "o1",
        action: "product.created",
        entityType: "product",
        entityId: "p1",
        metadata: { fields: ["name"] },
      }) as unknown,
    });
  });

  it("usa JsonNull cuando no hay metadatos y nulos explícitos", async () => {
    const { service, prisma } = build();
    await service.record({ action: "auth.login", entityType: "session" });
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: {
        actorId: null,
        organizationId: null,
        action: "auth.login",
        entityType: "session",
        entityId: null,
        metadata: Prisma.JsonNull,
      },
    });
  });

  it("toma la organización del contexto cuando la entrada no la indica (política de audit_logs)", async () => {
    const { service } = build();
    const tx = { auditLog: { create: jest.fn().mockResolvedValue({ id: "a3" }) } };
    await runInTenantScope(
      { userId: "u1", organizationId: "o9", client: tx as unknown as Prisma.TransactionClient },
      () =>
        service.record(
          { actorId: "u1", action: "auth.change_password", entityType: "user", entityId: "u1" },
          tx as unknown as Prisma.TransactionClient,
        ),
    );
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ organizationId: "o9" }) as unknown,
    });
  });

  it("con una transacción escribe dentro de ella, no en el cliente raíz", async () => {
    const { service, prisma } = build();
    const tx = { auditLog: { create: jest.fn().mockResolvedValue({ id: "a2" }) } };
    await service.record(
      { organizationId: "o1", action: "file.deleted", entityType: "file", entityId: "f1" },
      tx as unknown as Prisma.TransactionClient,
    );
    expect(tx.auditLog.create).toHaveBeenCalledTimes(1);
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it("lista solo la organización indicada y pagina", async () => {
    const { service, prisma } = build();
    await service.list({ skip: 5, take: 25, organizationId: "o1" });
    expect(prisma.auditLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: "o1" },
        skip: 5,
        take: 25,
        orderBy: { createdAt: "desc" },
      }),
    );
    expect(prisma.auditLog.count).toHaveBeenCalledWith({ where: { organizationId: "o1" } });
  });
});

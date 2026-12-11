import { ConflictException, NotFoundException } from "@nestjs/common";
import type { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { Prisma } from "../../infrastructure/prisma/generated/client";
import type { AuditService } from "../audit";
import { CategoriesService } from "./categories.service";

const ORG = "org-1";

describe("CategoriesService", () => {
  const row = {
    id: "c1",
    name: "Ropa",
    slug: "ropa",
    description: null,
    isActive: true,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    _count: { products: 2 },
  };

  function build() {
    const prisma = {
      category: {
        findMany: jest.fn().mockResolvedValue([row]),
        count: jest.fn().mockResolvedValue(1),
        findFirst: jest.fn().mockResolvedValue(row),
        create: jest.fn().mockResolvedValue(row),
        update: jest.fn().mockResolvedValue(row),
      },
      // Cubre ambas formas de $transaction: callback transaccional y lote de lecturas.
      $transaction: jest.fn(),
    };
    prisma.$transaction.mockImplementation((operation: unknown) =>
      typeof operation === "function"
        ? (operation as (tx: unknown) => Promise<unknown>)(prisma)
        : Promise.all(operation as Promise<unknown>[]),
    );
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    const service = new CategoriesService(
      prisma as unknown as PrismaService,
      audit as unknown as AuditService,
    );
    return { service, prisma, audit };
  }

  it("crea la categoría con slug derivado del nombre y audita", async () => {
    const { service, prisma, audit } = build();
    await service.create(ORG, { name: "Ropa Niño" }, "admin");
    expect(prisma.category.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { organizationId: ORG, name: "Ropa Niño", slug: "ropa-nino", description: null },
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "category.created", actorId: "admin", organizationId: ORG }),
      expect.anything(),
    );
  });

  it("traduce el slug duplicado a 409", async () => {
    const { service, prisma } = build();
    prisma.category.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint", {
        code: "P2002",
        clientVersion: "test",
      }),
    );
    await expect(service.create(ORG, { name: "Ropa", slug: "ropa" }, "admin")).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it("pagina y filtra por organización, texto y estado", async () => {
    const { service, prisma } = build();
    const result = await service.list(ORG, { page: 2, pageSize: 10, search: "rop", isActive: true });
    expect(result.total).toBe(1);
    expect(prisma.category.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 10,
        take: 10,
        where: { organizationId: ORG, OR: expect.any(Array) as unknown, isActive: true },
      }),
    );
  });

  it("devuelve 404 si la categoría no existe en la organización", async () => {
    const { service, prisma } = build();
    prisma.category.findFirst.mockResolvedValue(null);
    await expect(service.getById(ORG, "missing")).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.category.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "missing", organizationId: ORG } }),
    );
  });

  it("actualiza campos y registra la auditoría", async () => {
    const { service, prisma, audit } = build();
    await service.update(ORG, "c1", { name: "Abrigos" }, "admin");
    expect(prisma.category.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { name: "Abrigos", slug: undefined, description: undefined } }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "category.updated", metadata: { fields: ["name"] } }),
      expect.anything(),
    );
  });

  it("registra la desactivación", async () => {
    const { service, audit } = build();
    await service.updateStatus(ORG, "c1", { isActive: false }, "admin");
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "category.deactivated", entityId: "c1", organizationId: ORG }),
      expect.anything(),
    );
  });
});

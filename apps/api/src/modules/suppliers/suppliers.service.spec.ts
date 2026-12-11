import { ConflictException, NotFoundException } from "@nestjs/common";
import type { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { Prisma } from "../../infrastructure/prisma/generated/client";
import type { AuditService } from "../audit";
import { createSupplierSchema, updateSupplierSchema } from "./dto/supplier-input.dto";
import { SuppliersService } from "./suppliers.service";

const ORG = "org-1";

describe("SuppliersService", () => {
  const row = {
    id: "su1",
    code: "PROV-001",
    name: "Suministros García S.L.",
    taxId: "B12345678",
    contactName: "Javier García",
    email: "ventas@example.com",
    phone: null,
    address: null,
    isActive: true,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  };

  function build() {
    const prisma = {
      supplier: {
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
    const service = new SuppliersService(
      prisma as unknown as PrismaService,
      audit as unknown as AuditService,
    );
    return { service, prisma, audit };
  }

  it("crea el proveedor con campos opcionales nulos y audita", async () => {
    const { service, prisma, audit } = build();
    await service.create(ORG, { code: "PROV-001", name: "Suministros García S.L." }, "admin");
    expect(prisma.supplier.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          organizationId: ORG,
          code: "PROV-001",
          name: "Suministros García S.L.",
          taxId: null,
          contactName: null,
          email: null,
          phone: null,
          address: null,
        },
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "supplier.created", actorId: "admin", organizationId: ORG }),
      expect.anything(),
    );
  });

  it("traduce el código duplicado a 409", async () => {
    const { service, prisma } = build();
    prisma.supplier.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint", {
        code: "P2002",
        clientVersion: "test",
      }),
    );
    await expect(
      service.create(ORG, { code: "PROV-001", name: "Repetido" }, "admin"),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("responde 404 si el proveedor no existe en la organización", async () => {
    const { service, prisma } = build();
    prisma.supplier.findFirst.mockResolvedValue(null);
    await expect(service.getById(ORG, "nope")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("busca por nombre, código o documento y filtra por organización y estado", async () => {
    const { service, prisma } = build();
    const result = await service.list(ORG, { page: 1, pageSize: 20, search: "gar", isActive: true });
    expect(result.total).toBe(1);
    expect(prisma.supplier.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: ORG, OR: expect.any(Array) as unknown, isActive: true },
      }),
    );
  });

  it("permite vaciar campos opcionales al actualizar", async () => {
    const { service, prisma, audit } = build();
    await service.update(ORG, "su1", { contactName: null, address: null }, "admin");
    expect(prisma.supplier.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          code: undefined,
          name: undefined,
          taxId: undefined,
          contactName: null,
          email: undefined,
          phone: undefined,
          address: null,
        },
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "supplier.updated", entityId: "su1", organizationId: ORG }),
      expect.anything(),
    );
  });

  it("audita la desactivación", async () => {
    const { service, audit } = build();
    await service.updateStatus(ORG, "su1", { isActive: false }, "admin");
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "supplier.deactivated", entityId: "su1" }),
      expect.anything(),
    );
  });

  it("valida código, email y actualización vacía", () => {
    const parsed = createSupplierSchema.parse({ code: "prov-001", name: "Suministros García" });
    expect(parsed.code).toBe("PROV-001");
    expect(createSupplierSchema.safeParse({ code: "PROV 1", name: "Suministros" }).success).toBe(
      false,
    );
    expect(
      createSupplierSchema.safeParse({
        code: "PROV-002",
        name: "Suministros",
        email: "no-email",
      }).success,
    ).toBe(false);
    expect(updateSupplierSchema.safeParse({}).success).toBe(false);
  });
});

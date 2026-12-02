import { ConflictException, NotFoundException } from "@nestjs/common";
import type { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { Prisma } from "../../infrastructure/prisma/generated/client";
import type { AuditService } from "../audit";
import { createCustomerSchema, updateCustomerSchema } from "./dto/customer-input.dto";
import { CustomersService } from "./customers.service";

describe("CustomersService", () => {
  const row = {
    id: "cu1",
    code: "CLI-001",
    name: "María López",
    taxId: "12345678Z",
    email: "maria@example.com",
    phone: null,
    address: null,
    isActive: true,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  };

  function build() {
    const prisma = {
      customer: {
        findMany: jest.fn().mockResolvedValue([row]),
        count: jest.fn().mockResolvedValue(1),
        findUnique: jest.fn().mockResolvedValue(row),
        create: jest.fn().mockResolvedValue(row),
        update: jest.fn().mockResolvedValue(row),
      },
      $transaction: jest.fn().mockResolvedValue([[row], 1]),
    };
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    const service = new CustomersService(
      prisma as unknown as PrismaService,
      audit as unknown as AuditService,
    );
    return { service, prisma, audit };
  }

  it("crea el cliente con campos opcionales nulos y audita", async () => {
    const { service, prisma, audit } = build();
    await service.create({ code: "CLI-001", name: "María López" }, "admin");
    expect(prisma.customer.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          code: "CLI-001",
          name: "María López",
          taxId: null,
          email: null,
          phone: null,
          address: null,
        },
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "customer.created", actorId: "admin" }),
    );
  });

  it("traduce el código duplicado a 409", async () => {
    const { service, prisma } = build();
    prisma.customer.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint", {
        code: "P2002",
        clientVersion: "test",
      }),
    );
    await expect(
      service.create({ code: "CLI-001", name: "Repetido" }, "admin"),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("responde 404 si el cliente no existe", async () => {
    const { service, prisma } = build();
    prisma.customer.findUnique.mockResolvedValue(null);
    await expect(service.getById("nope")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("busca por nombre, código o documento y filtra por estado", async () => {
    const { service, prisma } = build();
    const result = await service.list({
      page: 1,
      pageSize: 20,
      search: "mar",
      isActive: false,
    });
    expect(result.total).toBe(1);
    expect(prisma.customer.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { OR: expect.any(Array) as unknown, isActive: false },
      }),
    );
  });

  it("permite vaciar campos opcionales al actualizar", async () => {
    const { service, prisma, audit } = build();
    await service.update("cu1", { email: null, phone: null }, "admin");
    expect(prisma.customer.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          code: undefined,
          name: undefined,
          taxId: undefined,
          email: null,
          phone: null,
          address: undefined,
        },
      }),
    );
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "customer.updated", entityId: "cu1" }),
    );
  });

  it("audita la desactivación", async () => {
    const { service, audit } = build();
    await service.updateStatus("cu1", { isActive: false }, "admin");
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "customer.deactivated", entityId: "cu1" }),
    );
  });

  it("valida código, email y actualización vacía", () => {
    const parsed = createCustomerSchema.parse({ code: "cli-001", name: "María López" });
    expect(parsed.code).toBe("CLI-001");
    expect(createCustomerSchema.safeParse({ code: "CLI 1", name: "María" }).success).toBe(false);
    expect(
      createCustomerSchema.safeParse({ code: "CLI-002", name: "María", email: "no-email" }).success,
    ).toBe(false);
    expect(updateCustomerSchema.safeParse({}).success).toBe(false);
  });
});

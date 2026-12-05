import { ConflictException } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../../infrastructure/prisma/generated/client";
import type { AuditService } from "../audit/audit.service";
import type { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { DEFAULT_ORGANIZATION_ID } from "../organizations/organization-context.service";
import { CustomersService } from "./customers.service";

/**
 * Integración real contra PostgreSQL. Requiere TEST_DATABASE_URL apuntando a una base
 * de pruebas dedicada (nunca la de desarrollo). Sin esa variable, la suite se omite.
 */
const testUrl = process.env["TEST_DATABASE_URL"];
const describeIfDb = testUrl ? describe : describe.skip;

describeIfDb("CustomersService (integración con PostgreSQL)", () => {
  let prisma: PrismaClient;
  let service: CustomersService;
  const actorId = "00000000-0000-4000-8000-00000000a003";
  const tag = `ic-${String(Date.now())}`;
  const code = tag.toUpperCase();
  const ORG = DEFAULT_ORGANIZATION_ID;

  beforeAll(() => {
    prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: testUrl ?? "" }) });
    const audit = { record: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    service = new CustomersService(prisma as unknown as PrismaService, audit);
  });

  afterAll(async () => {
    await prisma.customer.deleteMany({ where: { code } });
    await prisma.$disconnect();
  });

  it("crea el cliente y persiste el cambio de estado", async () => {
    const created = await service.create(
      ORG,
      { code, name: "Cliente de integración", email: "cliente@example.com" },
      actorId,
    );
    expect(created.code).toBe(code);

    const deactivated = await service.updateStatus(ORG, created.id, { isActive: false }, actorId);
    expect(deactivated.isActive).toBe(false);
  });

  it("rechaza un código duplicado contra la restricción única real", async () => {
    await expect(
      service.create(ORG, { code, name: "Cliente duplicado" }, actorId),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});

import { BadRequestException } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { createHash } from "node:crypto";

import { PrismaClient } from "../../../infrastructure/prisma/generated/client";
import type { PrismaService } from "../../../infrastructure/prisma/prisma.module";
import { MailService, type MailMessage } from "../../../common/mail/mail.service";
import type { PasswordService } from "../../../common/security/password.service";
import type { AuditService } from "../../audit/audit.service";
import { PasswordResetService } from "./password-reset.service";
import type { SessionService } from "./session.service";
import type { TenantUnitOfWork } from "../../../infrastructure/prisma/tenant-unit-of-work";

/** Doble de correo que guarda lo enviado para inspeccionarlo en las pruebas. */
class FakeMail extends MailService {
  constructor(private readonly sent: MailMessage[]) {
    super();
  }

  send(message: MailMessage): Promise<void> {
    this.sent.push(message);
    return Promise.resolve();
  }
}

/**
 * Integración real contra PostgreSQL del flujo de recuperación de contraseña.
 * Requiere TEST_DATABASE_URL apuntando a una base de pruebas dedicada.
 */
const testUrl = process.env["TEST_DATABASE_URL"];
const describeIfDb = testUrl ? describe : describe.skip;

const SHARED_HASH = "$argon2id$v=19$m=65536,t=3,p=4$c2FsdHNhbHRzYWx0$aGFzaGhhc2hoYXNoaGFzaA";

describeIfDb("PasswordResetService (integración con PostgreSQL)", () => {
  let prisma: PrismaClient;
  let service: PasswordResetService;
  let userId: string;
  const sent: MailMessage[] = [];
  const tag = `pwreset-${String(Date.now())}`;
  const email = `${tag}@example.test`;

  const fakeMail = new FakeMail(sent);
  const fakePasswords = {
    hash: (plain: string): Promise<string> => Promise.resolve(`hashed:${plain}`),
  };
  const fakeAudit = { record: (): Promise<void> => Promise.resolve() };
  const sessions = {
    revokeAllForUser: (): Promise<number> => Promise.resolve(1),
  };
  const unitOfWork = {
    run: <T>(_context: unknown, fn: () => Promise<T>): Promise<T> => fn(),
  } as unknown as TenantUnitOfWork;

  beforeAll(async () => {
    process.env["WEB_ORIGIN"] = "http://localhost:3000";
    prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: testUrl ?? "" }) });
    service = new PasswordResetService(
      prisma as unknown as PrismaService,
      fakePasswords as unknown as PasswordService,
      sessions as unknown as SessionService,
      fakeAudit as unknown as AuditService,
      fakeMail,
      unitOfWork,
    );
    const user = await prisma.user.create({
      data: { email, name: "Recuperación", passwordHash: SHARED_HASH },
    });
    userId = user.id;
  });

  afterAll(async () => {
    await prisma.passwordResetToken.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
  });

  function tokenFromLastMail(): string {
    const message = sent.at(-1);
    if (!message) {
      throw new Error("No se envió ningún correo");
    }
    const match = /token=([^\s]+)/.exec(message.text);
    if (!match?.[1]) {
      throw new Error("El correo no contiene un token");
    }
    return decodeURIComponent(match[1]);
  }

  it("un correo desconocido no escribe tokens ni envía nada", async () => {
    const before = await prisma.passwordResetToken.count();
    await service.request(`desconocido-${tag}@example.test`);

    expect(await prisma.passwordResetToken.count()).toBe(before);
    expect(sent).toHaveLength(0);
  });

  it("guarda solo el hash y el enlace permite cambiar la contraseña una vez", async () => {
    await service.request(email);

    const token = tokenFromLastMail();
    expect(sent.at(-1)?.to).toBe(email);

    const rows = await prisma.passwordResetToken.findMany({ where: { userId } });
    expect(rows).toHaveLength(1);
    const row = rows[0] as (typeof rows)[number];
    expect(row.tokenHash).toBe(createHash("sha256").update(token).digest("hex"));
    expect(row.tokenHash).not.toBe(token);
    expect(row.usedAt).toBeNull();

    await service.confirm(token, "NuevaClave1234");

    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    expect(user.passwordHash).toBe("hashed:NuevaClave1234");
    const used = await prisma.passwordResetToken.findUniqueOrThrow({ where: { id: row.id } });
    expect(used.usedAt).not.toBeNull();
  });

  it("el mismo enlace no sirve dos veces", async () => {
    await service.request(email);
    const token = tokenFromLastMail();
    await service.confirm(token, "OtraClave1234");

    await expect(service.confirm(token, "TerceraClave1234")).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it("solicitar de nuevo invalida el enlace anterior", async () => {
    await service.request(email);
    const first = tokenFromLastMail();
    await service.request(email);
    const second = tokenFromLastMail();
    expect(first).not.toBe(second);

    await expect(service.confirm(first, "ClaveVieja1234")).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.confirm(second, "ClaveNueva1234")).resolves.toBeUndefined();
  });

  it("un token caducado se rechaza sin tocar la contraseña", async () => {
    await service.request(email);
    const token = tokenFromLastMail();
    await prisma.passwordResetToken.updateMany({
      where: { userId },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
    const before = await prisma.user.findUniqueOrThrow({ where: { id: userId } });

    await expect(service.confirm(token, "ClaveCaducada1234")).rejects.toBeInstanceOf(
      BadRequestException,
    );
    const after = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    expect(after.passwordHash).toBe(before.passwordHash);
  });
});

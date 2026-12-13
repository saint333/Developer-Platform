import { UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../../../infrastructure/prisma/generated/client";
import type { PrismaService } from "../../../infrastructure/prisma/prisma.module";
import { hashToken, SessionService } from "./session.service";

/**
 * Integración real contra PostgreSQL: rotación concurrente de refresh tokens.
 * Requiere TEST_DATABASE_URL apuntando a una base de pruebas dedicada (nunca la de desarrollo).
 */
const testUrl = process.env["TEST_DATABASE_URL"];
const describeIfDb = testUrl ? describe : describe.skip;

describeIfDb("SessionService.rotate (integración con PostgreSQL)", () => {
  let prisma: PrismaClient;
  let service: SessionService;
  const tag = `sess-${String(Date.now())}`;
  const meta = { userAgent: "jest", ipAddress: "127.0.0.1" };
  let userId: string;

  beforeAll(async () => {
    process.env["JWT_SECRET"] ??= "test-secret-with-at-least-32-characters-xx";
    prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: testUrl ?? "" }) });
    service = new SessionService(
      prisma as unknown as PrismaService,
      new JwtService({ secret: process.env["JWT_SECRET"] }),
    );
    const user = await prisma.user.create({
      data: { email: `${tag}@example.test`, name: "Sesión de integración", passwordHash: "not-used" },
    });
    userId = user.id;
  });

  afterAll(async () => {
    await prisma.session.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
  });

  async function freshToken(): Promise<string> {
    const pair = await service.createSession(userId, meta);
    return pair.refreshToken;
  }

  it("dos rotaciones simultáneas con el mismo token: exactamente una tiene éxito", async () => {
    const token = await freshToken();
    const results = await Promise.allSettled([service.rotate(token, meta), service.rotate(token, meta)]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(UnauthorizedException);
  });

  it("tras la carrera, solo se emite un token nuevo en la familia y el original queda revocado", async () => {
    const token = await freshToken();
    const original = await prisma.session.findUniqueOrThrow({ where: { tokenHash: hashToken(token) } });
    await Promise.allSettled([service.rotate(token, meta), service.rotate(token, meta)]);

    const inFamily = await prisma.session.findMany({ where: { familyId: original.familyId } });
    // Original + un único sucesor: la segunda petición no emitió ningún token.
    expect(inFamily).toHaveLength(2);
    expect(inFamily.find((s) => s.id === original.id)?.revokedAt).not.toBeNull();
  });

  it("tras una carrera, el cliente que ganó conserva un sucesor utilizable", async () => {
    const token = await freshToken();
    const results = await Promise.allSettled([service.rotate(token, meta), service.rotate(token, meta)]);
    const winner = results.find((r) => r.status === "fulfilled") as PromiseFulfilledResult<{
      refreshToken: string;
    }>;
    // ADR 044: la petición perdedora no revoca la familia, así que el sucesor sigue sirviendo.
    await expect(service.rotate(winner.value.refreshToken, meta)).resolves.toBeDefined();
  });

  it("reutilizar un token ya consumido revoca la familia y rechaza", async () => {
    const token = await freshToken();
    const first = await service.rotate(token, meta);
    await expect(service.rotate(token, meta)).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(service.rotate(first.refreshToken, meta)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("rotación normal emite un token nuevo que sirve una vez", async () => {
    const token = await freshToken();
    const next = await service.rotate(token, meta);
    expect(next.refreshToken).not.toBe(token);
    await expect(service.rotate(next.refreshToken, meta)).resolves.toBeDefined();
  });

  it("token expirado o revocado no rota", async () => {
    const token = await freshToken();
    await prisma.session.updateMany({
      where: { userId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await expect(service.rotate(token, meta)).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

import { ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../../infrastructure/prisma/generated/client";
import type { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { AuditService } from "../audit/audit.service";
import { PermissionsService } from "../permissions/permissions.service";
import { DEFAULT_ORGANIZATION_ID } from "../organizations/organization-context.service";
import { RolesService } from "./roles.service";

/**
 * AUD-006 contra PostgreSQL real: aislamiento de roles personalizados por organización,
 * inmutabilidad de roles de sistema y prohibición de conceder permisos que el actor no tiene.
 */
const testUrl = process.env["TEST_DATABASE_URL"];
const describeIfDb = testUrl ? describe : describe.skip;

const ORG_A = DEFAULT_ORGANIZATION_ID;
const ORG_B = "00000000-0000-4000-8000-0000000000c2";
const tag = `R${String(Date.now())}`;
const A_PERMISSIONS = ["roles.manage", "roles.read", "users.read"];

describeIfDb("RolesService (integración con PostgreSQL)", () => {
  let prisma: PrismaClient;
  let db: PrismaService;
  let roles: RolesService;
  let userA: string;
  let userB: string;
  let systemRoleId: string;

  beforeAll(async () => {
    prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: testUrl ?? "" }) });
    db = prisma as unknown as PrismaService;
    const audit = new AuditService(db);
    roles = new RolesService(db, audit, new PermissionsService(db, audit));

    for (const code of [
      "roles.read",
      "roles.manage",
      "users.read",
      "sales.confirm",
      "permissions.create",
    ]) {
      await prisma.permission.upsert({
        where: { code },
        update: {},
        create: { code, description: `Permiso de integración ${code}` },
      });
    }

    await prisma.organization.upsert({
      where: { id: ORG_B },
      update: { isActive: true },
      create: { id: ORG_B, name: "Organización B de roles", slug: `roles-b-${tag}` },
    });

    userA = randomUUID();
    userB = randomUUID();
    for (const [userId, organizationId] of [
      [userA, ORG_A],
      [userB, ORG_B],
    ] as const) {
      await prisma.user.create({
        data: {
          id: userId,
          email: `${userId}@roles.test.local`,
          name: "Usuario de roles",
          passwordHash: "x",
          organizationMembers: { create: { organizationId, status: "ACTIVE" } },
        },
      });
    }

    const usersRead = await prisma.permission.findUniqueOrThrow({ where: { code: "users.read" } });
    const system = await prisma.role.create({
      data: {
        name: `${tag}_SYSTEM`,
        isSystem: true,
        permissions: { create: [{ permissionId: usersRead.id }] },
      },
    });
    systemRoleId = system.id;
  });

  afterAll(async () => {
    await prisma.role.deleteMany({ where: { name: { startsWith: tag } } });
    await prisma.auditLog.deleteMany({
      where: { OR: [{ organizationId: ORG_B }, { organizationId: ORG_A, action: { startsWith: "role." } }] },
    });
    await prisma.organizationMember.deleteMany({ where: { organizationId: ORG_B } });
    await prisma.user.deleteMany({ where: { id: { in: [userA, userB] } } });
    await prisma.organization.deleteMany({ where: { id: ORG_B } });
    await prisma.$disconnect();
  });

  it("A crea un rol personalizado que B no puede leer ni modificar", async () => {
    const name = `${tag}_A`;
    const created = await roles.create(
      ORG_A,
      { name, permissionCodes: ["users.read"] },
      userA,
      A_PERMISSIONS,
    );
    expect(created.organizationId).toBe(ORG_A);
    expect(created.isSystem).toBe(false);

    const listB = await roles.list(ORG_B);
    expect(listB.some((role) => role.id === created.id)).toBe(false);

    await expect(roles.getById(ORG_B, created.id)).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      roles.update(ORG_B, created.id, { description: "hack" }, userB, A_PERMISSIONS),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      roles.setPermissions(ORG_B, created.id, { permissionCodes: [] }, userB, A_PERMISSIONS),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("B no puede asignar un rol personalizado de A a un miembro de B", async () => {
    const created = await roles.create(
      ORG_A,
      { name: `${tag}_A_ASSIGN`, permissionCodes: [] },
      userA,
      A_PERMISSIONS,
    );
    await expect(
      roles.assignToUser(ORG_B, created.id, userB, userB, A_PERMISSIONS),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("un administrador de tenant no puede modificar ni asignar un rol de sistema", async () => {
    await expect(
      roles.update(ORG_A, systemRoleId, { description: "hack" }, userA, A_PERMISSIONS),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      roles.setPermissions(
        ORG_A,
        systemRoleId,
        { permissionCodes: ["users.read"] },
        userA,
        A_PERMISSIONS,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      roles.assignToUser(ORG_A, systemRoleId, userA, userA, A_PERMISSIONS),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      roles.removeFromUser(ORG_A, systemRoleId, userA, userA, A_PERMISSIONS),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("no se puede crear un rol con el nombre reservado de un rol de sistema", async () => {
    await expect(
      roles.create(
        ORG_A,
        { name: `${tag}_SYSTEM`, permissionCodes: [] },
        userA,
        A_PERMISSIONS,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("no se conceden permisos reservados ni permisos que el actor no tiene", async () => {
    await expect(
      roles.create(
        ORG_A,
        { name: `${tag}_PLATFORM`, permissionCodes: ["permissions.create"] },
        userA,
        [...A_PERMISSIONS, "permissions.create"],
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      roles.create(
        ORG_A,
        { name: `${tag}_EXCESS`, permissionCodes: ["sales.confirm"] },
        userA,
        A_PERMISSIONS,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("un rol con permisos fuera del actor no se le puede asignar", async () => {
    const created = await roles.create(
      ORG_A,
      { name: `${tag}_SALES`, permissionCodes: ["sales.confirm"] },
      userA,
      [...A_PERMISSIONS, "sales.confirm"],
    );
    await expect(
      roles.assignToUser(ORG_A, created.id, userA, userA, A_PERMISSIONS),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("sin roles.manage no se modifica ni un rol propio", async () => {
    const created = await roles.create(
      ORG_A,
      { name: `${tag}_READONLY`, permissionCodes: [] },
      userA,
      A_PERMISSIONS,
    );
    await expect(
      roles.update(ORG_A, created.id, { description: "x" }, userB, ["roles.read"]),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  describe("auditoría transaccional (AUD-022)", () => {
    const failingAudit = {
      record: () => Promise.reject(new Error("auditoría no disponible")),
    } as unknown as AuditService;

    function withFailingAudit(): RolesService {
      return new RolesService(db, failingAudit, new PermissionsService(db, new AuditService(db)));
    }

    it("no deja el rol si la auditoría del alta falla", async () => {
      const name = `${tag}_TX_CREATE`;
      await expect(
        withFailingAudit().create(ORG_A, { name, permissionCodes: [] }, userA, A_PERMISSIONS),
      ).rejects.toThrow(/auditoría no disponible/);
      expect(await prisma.role.count({ where: { name } })).toBe(0);
    });

    it("restaura el contenido anterior si la auditoría de la edición falla", async () => {
      const created = await roles.create(
        ORG_A,
        { name: `${tag}_TX_UPDATE`, permissionCodes: [], description: "Antes" },
        userA,
        A_PERMISSIONS,
      );
      await expect(
        withFailingAudit().update(ORG_A, created.id, { description: "Después" }, userA, A_PERMISSIONS),
      ).rejects.toThrow(/auditoría no disponible/);
      const after = await prisma.role.findUniqueOrThrow({ where: { id: created.id } });
      expect(after.description).toBe("Antes");
    });

    it("conserva los permisos anteriores si la auditoría de setPermissions falla", async () => {
      const created = await roles.create(
        ORG_A,
        { name: `${tag}_TX_PERMS`, permissionCodes: ["users.read"] },
        userA,
        A_PERMISSIONS,
      );
      await expect(
        withFailingAudit().setPermissions(
          ORG_A,
          created.id,
          { permissionCodes: [] },
          userA,
          A_PERMISSIONS,
        ),
      ).rejects.toThrow(/auditoría no disponible/);
      const permissions = await prisma.rolePermission.count({ where: { roleId: created.id } });
      expect(permissions).toBe(1);
    });

    it("no deja la asignación si la auditoría falla y no la retira si falla el borrado", async () => {
      const created = await roles.create(
        ORG_A,
        { name: `${tag}_TX_ASSIGN`, permissionCodes: [] },
        userA,
        A_PERMISSIONS,
      );
      const failing = withFailingAudit();
      await expect(
        failing.assignToUser(ORG_A, created.id, userA, userA, A_PERMISSIONS),
      ).rejects.toThrow(/auditoría no disponible/);
      const assigned = await prisma.userRole.count({
        where: { organizationId: ORG_A, roleId: created.id, userId: userA },
      });
      expect(assigned).toBe(0);

      await roles.assignToUser(ORG_A, created.id, userA, userA, A_PERMISSIONS);
      await expect(
        failing.removeFromUser(ORG_A, created.id, userA, userA, A_PERMISSIONS),
      ).rejects.toThrow(/auditoría no disponible/);
      const stillAssigned = await prisma.userRole.count({
        where: { organizationId: ORG_A, roleId: created.id, userId: userA },
      });
      expect(stillAssigned).toBe(1);
    });

    it("registra exactamente un evento de auditoría cuando la operación termina bien", async () => {
      const name = `${tag}_TX_EVENT`;
      const created = await roles.create(
        ORG_A,
        { name, permissionCodes: [] },
        userA,
        A_PERMISSIONS,
      );
      const events = await prisma.auditLog.count({
        where: { organizationId: ORG_A, action: "role.created", entityId: created.id },
      });
      expect(events).toBe(1);
    });
  });

  it("dos organizaciones pueden usar el mismo nombre de rol personalizado", async () => {
    const name = `${tag}_SAME`;
    const roleA = await roles.create(
      ORG_A,
      { name, permissionCodes: [] },
      userA,
      A_PERMISSIONS,
    );
    const roleB = await roles.create(
      ORG_B,
      { name, permissionCodes: [] },
      userB,
      A_PERMISSIONS,
    );
    expect(roleA.id).not.toBe(roleB.id);
    const listA = await roles.list(ORG_A);
    const listB = await roles.list(ORG_B);
    expect(listA.some((role) => role.id === roleB.id)).toBe(false);
    expect(listB.some((role) => role.id === roleA.id)).toBe(false);
  });
});

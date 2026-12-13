import { config } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/infrastructure/prisma/generated/client";
import { loadEnv } from "../src/config/env";

config({ path: "../../.env" });

/**
 * Datos de apoyo para las pruebas E2E del selector de organización (ADR 027).
 * Idempotente: se puede ejecutar antes de cada tanda de E2E. Requiere haber ejecutado el seed.
 *
 * Crea una segunda organización («Sucursal Norte»), la membresía activa del administrador en ambas
 * y un almacén distinto en cada una, para comprobar que el cambio de organización cambia los datos.
 */

const DEFAULT_ORGANIZATION_ID = "00000000-0000-4000-8000-000000000001";
const NORTH_ORGANIZATION_ID = "00000000-0000-4000-8000-000000000002";

const WAREHOUSES = [
  { organizationId: DEFAULT_ORGANIZATION_ID, code: "E2E-CEN", name: "Almacén Centro" },
  { organizationId: NORTH_ORGANIZATION_ID, code: "E2E-NOR", name: "Almacén Norte" },
];

async function main(): Promise<void> {
  const env = loadEnv();
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: env.MIGRATE_DATABASE_URL ?? env.DATABASE_URL }) });
  const adminEmail = process.env["SEED_ADMIN_EMAIL"] ?? "admin@example.com";
  try {
    const user = await prisma.user.findUniqueOrThrow({ where: { email: adminEmail } });
    const role = await prisma.role.findFirstOrThrow({
      where: { name: "SUPER_ADMIN", isSystem: true },
    });

    await prisma.organization.upsert({
      where: { id: NORTH_ORGANIZATION_ID },
      update: { isActive: true },
      create: { id: NORTH_ORGANIZATION_ID, name: "Sucursal Norte", slug: "norte" },
    });

    for (const organizationId of [DEFAULT_ORGANIZATION_ID, NORTH_ORGANIZATION_ID]) {
      await prisma.organizationMember.upsert({
        where: { organizationId_userId: { organizationId, userId: user.id } },
        update: { status: "ACTIVE" },
        create: { organizationId, userId: user.id, status: "ACTIVE" },
      });
      await prisma.userRole.upsert({
        where: {
          userId_roleId_organizationId: { userId: user.id, roleId: role.id, organizationId },
        },
        update: {},
        create: { userId: user.id, roleId: role.id, organizationId },
      });
    }

    for (const warehouse of WAREHOUSES) {
      await prisma.warehouse.upsert({
        where: {
          organizationId_code: { organizationId: warehouse.organizationId, code: warehouse.code },
        },
        update: { name: warehouse.name, isActive: true },
        create: warehouse,
      });
    }

    console.log("E2E: segunda organización, membresías y almacenes listos.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

import { config } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import * as argon2 from "argon2";
import { PrismaClient } from "../src/infrastructure/prisma/generated/client";
import type { Prisma } from "../src/infrastructure/prisma/generated/client";
import { loadEnv } from "../src/config/env";

config({ path: "../../.env" });

/** Mismo id que la migración multiempresa (ADR 026). */
const DEFAULT_ORGANIZATION_ID = "00000000-0000-4000-8000-000000000001";

/** Permisos base `recurso.acción` (AGENTS §11). Los roles se configuran en datos. */
const PERMISSIONS = [
  { code: "organizations.read", description: "Ver la organización activa y sus miembros" },
  { code: "organizations.manage", description: "Editar la organización y gestionar sus miembros" },
  { code: "organizations.admin", description: "Crear, listar y suspender organizaciones (plataforma)" },
  { code: "users.read", description: "Listar y ver usuarios" },
  { code: "users.create", description: "Crear usuarios" },
  { code: "users.update", description: "Editar usuarios" },
  { code: "categories.read", description: "Listar y ver categorías" },
  { code: "categories.create", description: "Crear categorías" },
  { code: "categories.update", description: "Editar categorías y su estado" },
  { code: "products.read", description: "Listar y ver productos" },
  { code: "products.create", description: "Crear productos" },
  { code: "products.update", description: "Editar productos y su estado" },
  { code: "variants.read", description: "Listar y ver variantes de producto" },
  { code: "variants.create", description: "Crear variantes de producto" },
  { code: "variants.update", description: "Editar variantes y su estado" },
  { code: "reports.read", description: "Consultar reportes agregados" },
  { code: "sales.read", description: "Listar y ver ventas" },
  { code: "sales.create", description: "Crear ventas en borrador" },
  { code: "sales.update", description: "Editar y cancelar ventas" },
  { code: "sales.confirm", description: "Confirmar ventas y generar salidas de inventario" },
  { code: "purchases.read", description: "Listar y ver compras" },
  { code: "purchases.create", description: "Crear compras en borrador" },
  { code: "purchases.update", description: "Editar y cancelar compras" },
  { code: "purchases.receive", description: "Recibir compras y generar entradas de inventario" },
  { code: "suppliers.read", description: "Listar y ver proveedores" },
  { code: "suppliers.create", description: "Crear proveedores" },
  { code: "suppliers.update", description: "Editar proveedores y su estado" },
  { code: "customers.read", description: "Listar y ver clientes" },
  { code: "customers.create", description: "Crear clientes" },
  { code: "customers.update", description: "Editar clientes y su estado" },
  { code: "warehouses.read", description: "Listar y ver almacenes" },
  { code: "warehouses.create", description: "Crear almacenes" },
  { code: "warehouses.update", description: "Editar almacenes y su estado" },
  { code: "inventory.read", description: "Consultar saldos y movimientos de inventario" },
  { code: "inventory.create_movement", description: "Registrar movimientos de inventario" },
  { code: "roles.read", description: "Ver roles y permisos" },
  { code: "roles.manage", description: "Crear roles y asignar permisos" },
  { code: "permissions.create", description: "Crear permisos en el catálogo de plataforma" },
  { code: "audit.read", description: "Consultar auditoría" },
  { code: "files.upload", description: "Subir archivos" },
  { code: "files.read", description: "Ver archivos de cualquier usuario" },
  { code: "files.delete", description: "Eliminar archivos de cualquier usuario" },
];

/**
 * Permisos del rol de sistema `VIEWER`, siempre de lectura. Un miembro añadido a una organización
 * sin rol recibe este rol (ADR 039); sin sus permisos no podría ni consultar datos.
 */
const VIEWER_PERMISSION_CODES = [
  "organizations.read",
  "products.read",
  "categories.read",
  "variants.read",
  "warehouses.read",
  "inventory.read",
  "customers.read",
  "suppliers.read",
  "purchases.read",
  "sales.read",
  "reports.read",
];

/** Busca el rol de sistema por su marca; el nombre no es único global desde AUD-006. */
async function ensureSystemRole(
  prisma: Prisma.TransactionClient,
  name: string,
  description: string,
): Promise<{ id: string }> {
  const existing = await prisma.role.findFirst({
    where: { name, isSystem: true },
    select: { id: true },
  });
  return (
    existing ??
    (await prisma.role.create({
      data: { name, description, isSystem: true },
      select: { id: true },
    }))
  );
}

/**
 * Sincroniza los permisos declarados y la composición de los roles de sistema (`SUPER_ADMIN` y
 * `VIEWER`). Es idempotente y no toca usuarios, roles existentes ni datos de negocio: `upgrade` lo
 * ejecuta al añadir módulos (F2, ADR 037) sin repetir el seed completo.
 */
async function syncPermissions(prisma: Prisma.TransactionClient): Promise<{ id: string }> {
  const permissions = await Promise.all(
    PERMISSIONS.map((p) =>
      prisma.permission.upsert({ where: { code: p.code }, update: {}, create: p }),
    ),
  );
  const role = await ensureSystemRole(prisma, "SUPER_ADMIN", "Acceso completo");
  for (const permission of permissions) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: role.id, permissionId: permission.id } },
      update: {},
      create: { roleId: role.id, permissionId: permission.id },
    });
  }
  const viewer = await ensureSystemRole(prisma, "VIEWER", "Solo lectura");
  const byCode = new Map(permissions.map((permission) => [permission.code, permission.id]));
  for (const code of VIEWER_PERMISSION_CODES) {
    // En una composición sin ese módulo el permiso no existe y se omite.
    const permissionId = byCode.get(code);
    if (!permissionId) continue;
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: viewer.id, permissionId } },
      update: {},
      create: { roleId: viewer.id, permissionId },
    });
  }
  return role;
}

async function main(): Promise<void> {
  const env = loadEnv();
  const permissionsOnly = process.argv.includes("--permissions-only");
  const adminPassword = process.env["SEED_ADMIN_PASSWORD"];
  if (!permissionsOnly && (!adminPassword || adminPassword.length < 8)) {
    throw new Error("Define SEED_ADMIN_PASSWORD (mínimo 8 caracteres) para crear el administrador inicial.");
  }
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: env.MIGRATE_DATABASE_URL ?? env.DATABASE_URL }) });
  const adminEmail = process.env["SEED_ADMIN_EMAIL"] ?? "admin@example.com";
  const password = adminPassword as string;
  try {
    // RLS está en FORCE: el propietario también queda sujeto a las políticas. La semilla fija en
    // su transacción el contexto de la organización predeterminada (filas de negocio) y la marca
    // `app.seeding` (rol de sistema, que es global). Ambas son locales a esta transacción.
    await prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`
          SELECT set_config('app.organization_id', ${DEFAULT_ORGANIZATION_ID}, true),
                 set_config('app.seeding', 'on', true)
        `;
        const role = await syncPermissions(tx);
        if (permissionsOnly) {
          console.log(
            `Permisos sincronizados (${String(PERMISSIONS.length)}), sin tocar usuarios ni datos de negocio.`,
          );
          return;
        }
        const user = await tx.user.upsert({
          where: { email: adminEmail },
          update: {},
          create: {
            email: adminEmail,
            name: "Administrador",
            passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
          },
        });
        const organization = await tx.organization.upsert({
          where: { id: DEFAULT_ORGANIZATION_ID },
          update: {},
          create: { id: DEFAULT_ORGANIZATION_ID, name: "Organización predeterminada", slug: "default" },
        });
        await tx.organizationMember.upsert({
          where: { organizationId_userId: { organizationId: organization.id, userId: user.id } },
          update: {},
          create: { organizationId: organization.id, userId: user.id },
        });
        await tx.userRole.upsert({
          where: {
            userId_roleId_organizationId: { userId: user.id, roleId: role.id, organizationId: organization.id },
          },
          update: {},
          create: { userId: user.id, roleId: role.id, organizationId: organization.id },
        });
        console.log(`Seed completado: administrador ${adminEmail} con rol SUPER_ADMIN.`);
      },
      { timeout: 60_000, maxWait: 10_000 },
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

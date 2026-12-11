import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../../infrastructure/prisma/generated/client";
import type { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { AuditService } from "../audit/audit.service";
import { FilesService, type FileActor } from "./files.service";
import type { FileStorage } from "./infrastructure/file-storage";

/**
 * Integridad real de archivos (AUD-021 y AUD-014) contra PostgreSQL.
 *
 * Comprueba que las restricciones existen en la base (no solo en el schema), que el aislamiento
 * por organización se aplica en cada operación y que los fallos entre almacenamiento y PostgreSQL
 * se compensan sin dejar huérfanos en ninguno de los dos lados.
 */
const testUrl = process.env["TEST_DATABASE_URL"];
const describeIfDb = testUrl ? describe : describe.skip;

const ORG = "00000000-0000-4000-8000-00000000d0c1";
const ORG_OTHER = "00000000-0000-4000-8000-00000000d0c2";
const USER_OWNER = "00000000-0000-4000-8000-00000000d1a1";
const USER_READER = "00000000-0000-4000-8000-00000000d1a2";
const USER_OUTSIDER = "00000000-0000-4000-8000-00000000d1a3";

class MemoryStorage implements FileStorage {
  readonly files = new Map<string, Buffer>();
  failSave = false;
  failDelete = false;

  save({ key, content }: { key: string; content: Buffer }): Promise<void> {
    if (this.failSave) {
      return Promise.reject(new Error("disco no disponible"));
    }
    this.files.set(key, content);
    return Promise.resolve();
  }

  read(key: string): Promise<Buffer> {
    const content = this.files.get(key);
    return content ? Promise.resolve(content) : Promise.reject(new Error(`archivo ausente: ${key}`));
  }

  delete(key: string): Promise<void> {
    if (this.failDelete) {
      return Promise.reject(new Error("no se pudo borrar el archivo"));
    }
    this.files.delete(key);
    return Promise.resolve();
  }
}

const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from("contenido-de-prueba"),
]);

describeIfDb("Archivos (integración con PostgreSQL)", () => {
  let prisma: PrismaClient;
  let storage: MemoryStorage;
  let service: FilesService;

  const owner: FileActor = { id: USER_OWNER, organizationId: ORG, permissions: [] };
  const reader: FileActor = { id: USER_READER, organizationId: ORG, permissions: ["files.read"] };
  const outsider: FileActor = { id: USER_OUTSIDER, organizationId: ORG_OTHER, permissions: ["files.read", "files.delete"] };
  const tag = `files-${String(Date.now())}`;

  beforeAll(async () => {
    process.env["JWT_SECRET"] ??= "integration-secret-with-at-least-32-characters";
    process.env["DATABASE_URL"] ??= testUrl;
    prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: testUrl ?? "" }) });
    const db = prisma as unknown as PrismaService;

    for (const organization of [
      { id: ORG, name: "Org archivos", slug: `files-${tag}` },
      { id: ORG_OTHER, name: "Org ajena", slug: `files-other-${tag}` },
    ]) {
      await prisma.organization.upsert({ where: { id: organization.id }, update: {}, create: organization });
    }
    for (const [id, email] of [
      [USER_OWNER, `owner-${tag}@test.local`],
      [USER_READER, `reader-${tag}@test.local`],
      [USER_OUTSIDER, `outsider-${tag}@test.local`],
    ] as const) {
      await prisma.user.upsert({
        where: { id },
        update: {},
        create: { id, email, passwordHash: "x", name: email },
      });
    }
    for (const [userId, organizationId] of [
      [USER_OWNER, ORG],
      [USER_READER, ORG],
      [USER_OUTSIDER, ORG_OTHER],
    ] as const) {
      await prisma.organizationMember.upsert({
        where: { organizationId_userId: { organizationId, userId } },
        update: {},
        create: { organizationId, userId, status: "ACTIVE" },
      });
    }

    storage = new MemoryStorage();
    service = new FilesService(db, new AuditService(db), storage);
  });

  afterEach(() => {
    storage.failSave = false;
    storage.failDelete = false;
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({ where: { organizationId: { in: [ORG, ORG_OTHER] } } });
    await prisma.storedFile.deleteMany({ where: { organizationId: { in: [ORG, ORG_OTHER] } } });
    await prisma.organizationMember.deleteMany({ where: { organizationId: { in: [ORG, ORG_OTHER] } } });
    await prisma.user.deleteMany({ where: { id: { in: [USER_OWNER, USER_READER, USER_OUTSIDER] } } });
    await prisma.organization.deleteMany({ where: { id: { in: [ORG, ORG_OTHER] } } });
    await prisma.$disconnect();
  });

  async function upload(name = "logo.png"): Promise<string> {
    const file = await service.upload(ORG, USER_OWNER, {
      originalName: name,
      mimeType: "image/png",
      sizeBytes: PNG.length,
      content: PNG,
    });
    return file.id;
  }

  it("las columnas son NOT NULL y owner_id tiene FK a users en PostgreSQL", async () => {
    const columns = await prisma.$queryRaw<Array<{ column_name: string; is_nullable: string }>>`
      SELECT column_name, is_nullable
      FROM information_schema.columns
      WHERE table_name = 'files' AND column_name IN ('organization_id', 'owner_id')
    `;
    expect(columns).toHaveLength(2);
    expect(columns.every((column) => column.is_nullable === "NO")).toBe(true);

    const foreignKeys = await prisma.$queryRaw<Array<{ name: string; delete_rule: string }>>`
      SELECT constraint_name AS name, delete_rule
      FROM information_schema.referential_constraints
      WHERE constraint_name = 'files_owner_id_fkey'
    `;
    expect(foreignKeys).toEqual([{ name: "files_owner_id_fkey", delete_rule: "RESTRICT" }]);
  });

  it("sube, consulta y descarga un archivo con su contenido", async () => {
    const id = await upload();
    const file = await service.getForUser(owner, id);
    expect(file.organizationId).toBe(ORG);
    expect(file.ownerId).toBe(USER_OWNER);
    const downloaded = await service.downloadForUser(owner, id);
    expect(downloaded.file.id).toBe(id);
    expect(downloaded.content.equals(PNG)).toBe(true);
  });

  it("el propietario ve sus archivos y files.read ve los de la organización", async () => {
    await upload("propio.png");
    const own = await service.listForUser(owner, { page: 1, pageSize: 50 });
    expect(own.items.every((item) => item.ownerId === USER_OWNER)).toBe(true);
    const all = await service.listForUser(reader, { page: 1, pageSize: 50 });
    expect(all.total).toBeGreaterThanOrEqual(own.total);
  });

  it("otra organización no puede leer, descargar ni borrar: 404, no 403", async () => {
    const id = await upload();
    await expect(service.getForUser(outsider, id)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.downloadForUser(outsider, id)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.deleteForUser(outsider, id)).rejects.toBeInstanceOf(NotFoundException);
    expect(storage.files.size).toBeGreaterThan(0);
  });

  it("un usuario sin permiso no accede al archivo de otro", async () => {
    const id = await upload();
    const stranger: FileActor = { id: USER_READER, organizationId: ORG, permissions: [] };
    await expect(service.getForUser(stranger, id)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("no crea metadatos si la organización no existe y compensa el almacenamiento", async () => {
    const before = storage.files.size;
    await expect(
      service.upload("00000000-0000-4000-8000-00000000dead", USER_OWNER, {
        originalName: "huerfano.png",
        mimeType: "image/png",
        sizeBytes: PNG.length,
        content: PNG,
      }),
    ).rejects.toThrow();
    expect(storage.files.size).toBe(before);
    expect(await prisma.storedFile.count({ where: { originalName: "huerfano.png" } })).toBe(0);
  });

  it("no crea metadatos si el propietario no existe y compensa el almacenamiento", async () => {
    const before = storage.files.size;
    await expect(
      service.upload(ORG, "00000000-0000-4000-8000-00000000beef", {
        originalName: "sin-dueno.png",
        mimeType: "image/png",
        sizeBytes: PNG.length,
        content: PNG,
      }),
    ).rejects.toThrow();
    expect(storage.files.size).toBe(before);
    expect(await prisma.storedFile.count({ where: { originalName: "sin-dueno.png" } })).toBe(0);
  });

  it("si falla el almacenamiento no deja fila en PostgreSQL", async () => {
    storage.failSave = true;
    await expect(upload("fallo-disco.png")).rejects.toThrow(/disco no disponible/);
    expect(await prisma.storedFile.count({ where: { originalName: "fallo-disco.png" } })).toBe(0);
  });

  it("si falla el borrado del almacenamiento conserva la fila y el contenido", async () => {
    const id = await upload("no-borrable.png");
    storage.failDelete = true;
    await expect(service.deleteForUser(owner, id)).rejects.toThrow(/no se pudo borrar/);
    expect(await prisma.storedFile.findUnique({ where: { id } })).not.toBeNull();
    expect(storage.files.size).toBeGreaterThan(0);
  });

  it("si falla PostgreSQL al borrar, restaura el contenido y conserva la fila", async () => {
    const id = await upload("borrado-compensado.png");
    const file = await prisma.storedFile.findUniqueOrThrow({ where: { id } });
    const db = prisma as unknown as PrismaService;
    const transaction = jest
      .spyOn(db, "$transaction")
      .mockRejectedValueOnce(new Error("transacción no disponible"));
    const failingService = new FilesService(db, new AuditService(db), storage);

    try {
      await expect(failingService.deleteForUser(owner, id)).rejects.toThrow(/transacción no disponible/);
    } finally {
      transaction.mockRestore();
    }
    expect(await prisma.storedFile.findUnique({ where: { id } })).not.toBeNull();
    expect(storage.files.get(file.storageKey)?.equals(PNG)).toBe(true);
  });

  it("no permite borrar un usuario con archivos (ON DELETE RESTRICT)", async () => {
    await upload("protegido.png");
    await expect(prisma.user.delete({ where: { id: USER_OWNER } })).rejects.toThrow();
    expect(await prisma.storedFile.count({ where: { ownerId: USER_OWNER } })).toBeGreaterThan(0);
  });

  it("borra metadatos, contenido y registra auditoría en la misma transacción", async () => {
    const id = await upload("efimero.png");
    const file = await prisma.storedFile.findUniqueOrThrow({ where: { id } });
    await service.deleteForUser(owner, id);
    expect(await prisma.storedFile.findUnique({ where: { id } })).toBeNull();
    expect(storage.files.has(file.storageKey)).toBe(false);
    expect(await prisma.auditLog.count({ where: { entityId: id, action: "file.deleted" } })).toBe(1);
  });
});

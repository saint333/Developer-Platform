import { ForbiddenException, PayloadTooLargeException, UnsupportedMediaTypeException } from "@nestjs/common";
import type { PrismaService } from "../../infrastructure/prisma/prisma.module";
import type { AuditService } from "../audit";
import { FilesService, validateUpload } from "./files.service";

describe("validateUpload", () => {
  const max = 1024;

  it("acepta un tipo permitido dentro del tamaño máximo", () => {
    expect(() => { validateUpload({ mimeType: "image/png", sizeBytes: 512 }, max); }).not.toThrow();
  });

  it("rechaza un tipo MIME no permitido con 415", () => {
    expect(() => { validateUpload({ mimeType: "application/x-msdownload", sizeBytes: 10 }, max); }).toThrow(
      UnsupportedMediaTypeException,
    );
  });

  it("rechaza un archivo que supera el máximo con 413", () => {
    expect(() => { validateUpload({ mimeType: "application/pdf", sizeBytes: max + 1 }, max); }).toThrow(
      PayloadTooLargeException,
    );
  });
});

describe("FilesService acceso a archivos", () => {
  const file = {
    id: "f1",
    ownerId: "owner",
    originalName: "documento.pdf",
    mimeType: "application/pdf",
    sizeBytes: 10,
    storageKey: "key-1",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
  };

  function build() {
    const prisma = {
      storedFile: {
        findUnique: jest.fn().mockResolvedValue(file),
        delete: jest.fn().mockResolvedValue(file),
        findMany: jest.fn().mockResolvedValue([file]),
        count: jest.fn().mockResolvedValue(1),
      },
      $transaction: jest.fn().mockResolvedValue([[file], 1]),
    };
    const storage = {
      save: jest.fn(),
      read: jest.fn().mockResolvedValue(Buffer.from("data")),
      delete: jest.fn().mockResolvedValue(undefined),
    };
    const audit = { record: jest.fn().mockResolvedValue(undefined) };
    const service = new FilesService(
      prisma as unknown as PrismaService,
      audit as unknown as AuditService,
      storage,
    );
    return { service, prisma, storage, audit };
  }

  it("permite al propietario descargar su archivo", async () => {
    const { service } = build();
    const result = await service.downloadForUser({ id: "owner", permissions: [] }, "f1");
    expect(result.content.toString()).toBe("data");
  });

  it("oculta el archivo a otro usuario sin files.read", async () => {
    const { service } = build();
    await expect(service.getForUser({ id: "other", permissions: [] }, "f1")).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it("permite el acceso ajeno con el permiso files.read", async () => {
    const { service } = build();
    await expect(
      service.getForUser({ id: "other", permissions: ["files.read"] }, "f1"),
    ).resolves.toMatchObject({ id: "f1" });
  });

  it("elimina el contenido y el registro solo con acceso autorizado", async () => {
    const { service, prisma, storage, audit } = build();
    await service.deleteForUser({ id: "other", permissions: ["files.delete"] }, "f1");
    expect(storage.delete).toHaveBeenCalledWith("key-1");
    expect(prisma.storedFile.delete).toHaveBeenCalledWith({ where: { id: "f1" } });
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "file.deleted" }));
  });
});

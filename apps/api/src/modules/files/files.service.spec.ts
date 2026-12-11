import {
  BadRequestException,
  ForbiddenException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from "@nestjs/common";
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

  it("acepta contenido cuya firma coincide con el tipo declarado", () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    expect(() => { validateUpload({ mimeType: "image/png", sizeBytes: png.length, content: png }, max); }).not.toThrow();
    const pdf = Buffer.from("%PDF-1.7 contenido", "ascii");
    expect(() => { validateUpload({ mimeType: "application/pdf", sizeBytes: pdf.length, content: pdf }, max); }).not.toThrow();
  });

  it("rechaza un ejecutable con MIME de imagen falso con 415", () => {
    // Cabecera MZ de un ejecutable de Windows declarado como PNG.
    const exe = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]);
    expect(() => { validateUpload({ mimeType: "image/png", sizeBytes: exe.length, content: exe }, max); }).toThrow(
      UnsupportedMediaTypeException,
    );
  });

  it("rechaza texto plano con bytes nulos (binario disfrazado)", () => {
    const bin = Buffer.from([0x68, 0x6f, 0x6c, 0x61, 0x00, 0x21]);
    expect(() => { validateUpload({ mimeType: "text/plain", sizeBytes: bin.length, content: bin }, max); }).toThrow(
      UnsupportedMediaTypeException,
    );
  });

  it("rechaza una extensión incoherente con el MIME declarado", () => {
    const pdf = Buffer.from("%PDF-1.7 contenido", "ascii");
    expect(() => { validateUpload({ mimeType: "application/pdf", sizeBytes: pdf.length, content: pdf, originalName: "factura.exe" }, max); }).toThrow(
      UnsupportedMediaTypeException,
    );
  });

  it("rechaza un ejecutable con nombre y MIME de imagen válidos", () => {
    const exe = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]);
    expect(() => { validateUpload({ mimeType: "image/png", sizeBytes: exe.length, content: exe, originalName: "foto.png" }, max); }).toThrow(
      UnsupportedMediaTypeException,
    );
  });

  it("rechaza un archivo vacío con 400", () => {
    expect(() => { validateUpload({ mimeType: "text/plain", sizeBytes: 0 }, max); }).toThrow(BadRequestException);
  });

  it("rechaza texto plano que no es UTF-8 válido", () => {
    const bad = Buffer.from([0x68, 0x6f, 0xc3, 0x28]);
    expect(() => { validateUpload({ mimeType: "text/plain", sizeBytes: bad.length, content: bad }, max); }).toThrow(
      UnsupportedMediaTypeException,
    );
  });

  it("rechaza un archivo que supera el máximo con 413", () => {
    expect(() => { validateUpload({ mimeType: "application/pdf", sizeBytes: max + 1 }, max); }).toThrow(
      PayloadTooLargeException,
    );
  });
});

const ORG = "org-1";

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
    const prisma: {
      storedFile: {
        findFirst: jest.Mock;
        create: jest.Mock;
        delete: jest.Mock;
        findMany: jest.Mock;
        count: jest.Mock;
      };
      $transaction: jest.Mock;
    } = {
      storedFile: {
        findFirst: jest.fn().mockResolvedValue(file),
        create: jest.fn().mockResolvedValue(file),
        delete: jest.fn().mockResolvedValue(file),
        findMany: jest.fn().mockResolvedValue([file]),
        count: jest.fn().mockResolvedValue(1),
      },
      $transaction: jest.fn(),
    };
    prisma.$transaction.mockImplementation((operation: unknown): Promise<unknown> => {
      if (typeof operation !== "function") {
        return Promise.resolve([[file], 1]);
      }
      return (operation as (client: typeof prisma) => Promise<unknown>)(prisma);
    });
    const storage = {
      save: jest.fn().mockResolvedValue(undefined),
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
    const result = await service.downloadForUser({ id: "owner", organizationId: ORG, permissions: [] }, "f1");
    expect(result.content.toString()).toBe("data");
  });

  it("oculta el archivo a otro usuario sin files.read", async () => {
    const { service } = build();
    await expect(service.getForUser({ id: "other", organizationId: ORG, permissions: [] }, "f1")).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it("permite el acceso ajeno con el permiso files.read", async () => {
    const { service } = build();
    await expect(
      service.getForUser({ id: "other", organizationId: ORG, permissions: ["files.read"] }, "f1"),
    ).resolves.toMatchObject({ id: "f1" });
  });

  it("elimina el contenido y el registro solo con acceso autorizado", async () => {
    const { service, prisma, storage, audit } = build();
    await service.deleteForUser({ id: "other", organizationId: ORG, permissions: ["files.delete"] }, "f1");
    expect(storage.delete).toHaveBeenCalledWith("key-1");
    expect(prisma.storedFile.delete).toHaveBeenCalledWith({ where: { id: "f1" } });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "file.deleted", organizationId: ORG }),
      expect.anything(),
    );
  });

  it("compensa el archivo si falla la transacción de metadatos al subir", async () => {
    const { service, prisma, storage } = build();
    prisma.storedFile.create.mockRejectedValueOnce(new Error("db caída"));

    await expect(
      service.upload(ORG, "owner", {
        originalName: "factura.pdf",
        mimeType: "application/pdf",
        sizeBytes: 11,
        content: Buffer.from("%PDF-1.7 ok"),
      }),
    ).rejects.toThrow("db caída");

    expect(storage.save).toHaveBeenCalledTimes(1);
    expect(storage.delete).toHaveBeenCalledWith(expect.any(String));
  });

  it("restaura el contenido si falla el borrado en base de datos", async () => {
    const { service, prisma, storage } = build();
    prisma.storedFile.delete.mockRejectedValueOnce(new Error("db caída"));

    await expect(
      service.deleteForUser({ id: "other", organizationId: ORG, permissions: ["files.delete"] }, "f1"),
    ).rejects.toThrow("db caída");

    expect(storage.delete).toHaveBeenCalledWith("key-1");
    expect(storage.save).toHaveBeenLastCalledWith({ key: "key-1", content: Buffer.from("data") });
  });
});

import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { extname } from "node:path";
import { loadEnv } from "../../config/env";
import type { StoredFile } from "../../infrastructure/prisma/generated/client";
import { AuditService } from "../audit";
import { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { FILE_STORAGE, FileStorage } from "./infrastructure/file-storage";
import type { ListFilesQuery } from "./dto/file.dto";

/** Tipos MIME permitidos para subidas (lista explícita, nunca "cualquiera"). */
export const ALLOWED_MIME_TYPES = ["image/png", "image/jpeg", "application/pdf", "text/plain"] as const;

export interface UploadInput {
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  content: Buffer;
}

/** Identidad mínima necesaria para autorizar el acceso a un archivo. */
export interface FileActor {
  id: string;
  organizationId: string;
  permissions: string[];
}

/** Firmas (magic bytes) de los tipos binarios permitidos. text/plain no tiene firma. */
const MAGIC_SIGNATURES: Record<string, Buffer[]> = {
  "image/png": [Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
  "image/jpeg": [Buffer.from([0xff, 0xd8, 0xff])],
  "application/pdf": [Buffer.from("%PDF-", "ascii")],
};

/** Extensiones coherentes con cada tipo MIME permitido. */
const ALLOWED_EXTENSIONS: Record<string, readonly string[]> = {
  "image/png": [".png"],
  "image/jpeg": [".jpg", ".jpeg"],
  "application/pdf": [".pdf"],
  "text/plain": [".txt"],
};

/** Comprueba que la extensión del nombre original es coherente con el MIME declarado. */
function extensionMatchesMime(originalName: string, mimeType: string): boolean {
  return ALLOWED_EXTENSIONS[mimeType]?.includes(extname(originalName).toLowerCase()) ?? false;
}

/** Comprueba que el contenido real coincide con el tipo declarado, no solo la cabecera MIME. */
function contentMatchesMime(mimeType: string, content: Buffer): boolean {
  const signatures = MAGIC_SIGNATURES[mimeType];
  if (signatures) {
    return signatures.some((sig) => content.subarray(0, sig.length).equals(sig));
  }
  // text/plain: UTF-8 válido y sin bytes nulos (los binarios suelen contenerlos).
  if (content.includes(0)) {
    return false;
  }
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(content);
    return true;
  } catch {
    return false;
  }
}

/** Valida tipo, tamaño y, si se informa, el contenido antes de tocar el almacenamiento. Lanza 415, 413 o 400. */
export function validateUpload(
  input: Pick<UploadInput, "mimeType" | "sizeBytes"> & { content?: Buffer; originalName?: string },
  maxSizeBytes: number,
): void {
  if (!(ALLOWED_MIME_TYPES as readonly string[]).includes(input.mimeType)) {
    throw new UnsupportedMediaTypeException(`Tipo de archivo no permitido: ${input.mimeType}`);
  }
  if (input.originalName !== undefined && !extensionMatchesMime(input.originalName, input.mimeType)) {
    throw new UnsupportedMediaTypeException("La extensión no coincide con el tipo declarado");
  }
  if (input.sizeBytes <= 0) {
    throw new BadRequestException("El archivo está vacío");
  }
  if (input.sizeBytes > maxSizeBytes) {
    throw new PayloadTooLargeException(`El archivo supera el máximo de ${String(maxSizeBytes)} bytes`);
  }
  if (input.content && !contentMatchesMime(input.mimeType, input.content)) {
    throw new UnsupportedMediaTypeException("El contenido no coincide con el tipo declarado");
  }
}

@Injectable()
export class FilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
  ) {}

  async upload(organizationId: string, ownerId: string, input: UploadInput): Promise<StoredFile> {
    validateUpload(input, loadEnv().FILES_MAX_SIZE_BYTES);

    // La clave es un UUID: el nombre original nunca forma parte de la ruta en disco.
    const storageKey = `${randomUUID()}${extname(input.originalName).toLowerCase().replace(/[^a-z0-9.]/g, "")}`;
    await this.storage.save({ key: storageKey, content: input.content });

    try {
      // Metadatos y auditoría comparten transacción; si falla, se compensa el archivo ya escrito.
      return await this.prisma.$transaction(async (tx) => {
        const file = await tx.storedFile.create({
          data: {
            organizationId,
            ownerId,
            originalName: input.originalName,
            mimeType: input.mimeType,
            sizeBytes: input.sizeBytes,
            storageKey,
          },
        });
        await this.audit.record(
          {
            organizationId,
            actorId: ownerId,
            action: "file.uploaded",
            entityType: "file",
            entityId: file.id,
            metadata: { mimeType: input.mimeType, sizeBytes: input.sizeBytes },
          },
          tx,
        );
        return file;
      });
    } catch (error) {
      // PostgreSQL y el sistema de archivos no comparten transacción: se elimina el huérfano.
      await this.storage.delete(storageKey).catch(() => undefined);
      throw error;
    }
  }

  async listForUser(actor: FileActor, query: ListFilesQuery): Promise<{ items: StoredFile[]; total: number }> {
    const where = {
      organizationId: actor.organizationId,
      ...(actor.permissions.includes("files.read") ? {} : { ownerId: actor.id }),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.storedFile.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.storedFile.count({ where }),
    ]);
    return { items, total };
  }

  async getForUser(actor: FileActor, id: string): Promise<StoredFile> {
    const file = await this.findOrThrow(actor.organizationId, id);
    this.assertAccess(actor, file, "files.read");
    return file;
  }

  async downloadForUser(actor: FileActor, id: string): Promise<{ file: StoredFile; content: Buffer }> {
    const file = await this.getForUser(actor, id);
    const content = await this.storage.read(file.storageKey);
    return { file, content };
  }

  async deleteForUser(actor: FileActor, id: string): Promise<void> {
    const file = await this.findOrThrow(actor.organizationId, id);
    this.assertAccess(actor, file, "files.delete");

    // Se lee antes de borrar para poder restaurar el contenido si la base de datos falla.
    const content = await this.storage.read(file.storageKey);
    await this.storage.delete(file.storageKey);
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.storedFile.delete({ where: { id } });
        await this.audit.record(
          {
            organizationId: actor.organizationId,
            actorId: actor.id,
            action: "file.deleted",
            entityType: "file",
            entityId: id,
            metadata: { ownerId: file.ownerId },
          },
          tx,
        );
      });
    } catch (error) {
      // La fila sigue existiendo: se devuelve el contenido para no dejar una referencia rota.
      await this.storage.save({ key: file.storageKey, content }).catch(() => undefined);
      throw error;
    }
  }

  /** Un archivo de otra organización no existe para esta: se responde 404, no 403. */
  private async findOrThrow(organizationId: string, id: string): Promise<StoredFile> {
    const file = await this.prisma.storedFile.findFirst({ where: { id, organizationId } });
    if (!file) {
      throw new NotFoundException("Archivo no encontrado");
    }
    return file;
  }

  /** El propietario siempre puede; el resto necesita el permiso indicado. */
  private assertAccess(actor: FileActor, file: StoredFile, permission: string): void {
    if (file.ownerId !== actor.id && !actor.permissions.includes(permission)) {
      throw new ForbiddenException("No tienes acceso a este archivo");
    }
  }
}

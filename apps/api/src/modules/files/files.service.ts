import { BadRequestException, Inject, Injectable, PayloadTooLargeException, UnsupportedMediaTypeException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { extname } from "node:path";
import { loadEnv } from "../../config/env";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { FILE_STORAGE, FileStorage } from "./infrastructure/file-storage";

/** Tipos MIME permitidos para subidas (lista explícita, nunca "cualquiera"). */
export const ALLOWED_MIME_TYPES = ["image/png", "image/jpeg", "application/pdf", "text/plain"] as const;

export interface UploadInput {
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  content: Buffer;
}

/** Valida tipo y tamaño antes de tocar el almacenamiento. Lanza 415 o 413 según el caso. */
export function validateUpload(input: Pick<UploadInput, "mimeType" | "sizeBytes">, maxSizeBytes: number): void {
  if (!(ALLOWED_MIME_TYPES as readonly string[]).includes(input.mimeType)) {
    throw new UnsupportedMediaTypeException(`Tipo de archivo no permitido: ${input.mimeType}`);
  }
  if (input.sizeBytes <= 0) {
    throw new BadRequestException("El archivo está vacío");
  }
  if (input.sizeBytes > maxSizeBytes) {
    throw new PayloadTooLargeException(`El archivo supera el máximo de ${String(maxSizeBytes)} bytes`);
  }
}

@Injectable()
export class FilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
  ) {}

  async upload(ownerId: string, input: UploadInput) {
    validateUpload(input, loadEnv().FILES_MAX_SIZE_BYTES);

    // La clave es un UUID: el nombre original nunca forma parte de la ruta en disco.
    const storageKey = `${randomUUID()}${extname(input.originalName).toLowerCase().replace(/[^a-z0-9.]/g, "")}`;
    await this.storage.save({ key: storageKey, content: input.content });

    const file = await this.prisma.storedFile.create({
      data: {
        ownerId,
        originalName: input.originalName,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        storageKey,
      },
    });
    await this.audit.record({
      actorId: ownerId,
      action: "file.uploaded",
      entityType: "file",
      entityId: file.id,
      metadata: { mimeType: input.mimeType, sizeBytes: input.sizeBytes },
    });
    return file;
  }
}

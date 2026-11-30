import { BadRequestException, Controller, Post, UploadedFile, UseGuards, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiCreatedResponse, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { loadEnv } from "../../config/env";
import { AuthenticatedUser } from "../auth/infrastructure/jwt.strategy";
import { FilesService } from "./files.service";

const maxSizeBytes = loadEnv().FILES_MAX_SIZE_BYTES;

/** Campos del archivo subido que usa el servicio (forma de multer, sin depender de su tipado global). */
interface UploadedFileShape {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

@ApiTags("files")
@ApiBearerAuth()
@Controller("files")
@UseGuards(JwtAuthGuard)
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Post()
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: maxSizeBytes, files: 1 } }))
  @ApiConsumes("multipart/form-data")
  @ApiBody({ schema: { type: "object", properties: { file: { type: "string", format: "binary" } }, required: ["file"] } })
  @ApiCreatedResponse({ description: "Archivo guardado y registrado" })
  @ApiUnauthorizedResponse({ description: "Token ausente o no válido" })
  upload(@UploadedFile() file: UploadedFileShape | undefined, @CurrentUser() user: AuthenticatedUser) {
    if (!file) {
      throw new BadRequestException("Falta el campo 'file' en la subida");
    }
    return this.files.upload(user.id, {
      originalName: file.originalname,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      content: file.buffer,
    });
  }
}

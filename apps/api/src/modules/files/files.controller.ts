import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiProduces,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import type { Response } from "express";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { ApiPaginationQuery } from "../../common/decorators/api-pagination-query.decorator";
import { RequirePermissions } from "../../common/decorators/require-permissions.decorator";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe";
import { loadEnv } from "../../config/env";
import type { StoredFile } from "../../infrastructure/prisma/generated/client";
import type { AuthenticatedUser } from "../auth/infrastructure/jwt.strategy";
import { FileResponseDto, PaginatedFilesDto, listFilesQuerySchema, type ListFilesQuery } from "./dto/file.dto";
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
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Post()
  @RequirePermissions("files.upload")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: maxSizeBytes, files: 1 } }))
  @ApiConsumes("multipart/form-data")
  @ApiBody({ schema: { type: "object", properties: { file: { type: "string", format: "binary" } }, required: ["file"] } })
  @ApiCreatedResponse({ type: FileResponseDto, description: "Archivo guardado y registrado" })
  @ApiUnauthorizedResponse({ description: "Token ausente o no válido" })
  @ApiForbiddenResponse({ description: "Falta el permiso files.upload" })
  async upload(
    @UploadedFile() file: UploadedFileShape | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<FileResponseDto> {
    if (!file) {
      throw new BadRequestException("Falta el campo 'file' en la subida");
    }
    const stored = await this.files.upload(user.organizationId, user.id, {
      originalName: file.originalname,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      content: file.buffer,
    });
    return toDto(stored);
  }

  @Get()
  @ApiPaginationQuery()
  @ApiOkResponse({ type: PaginatedFilesDto })
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(listFilesQuerySchema)) query: ListFilesQuery,
  ): Promise<PaginatedFilesDto> {
    const result = await this.files.listForUser(user, query);
    return Object.assign(new PaginatedFilesDto(), {
      items: result.items.map(toDto),
      total: result.total,
      page: query.page,
      pageSize: query.pageSize,
    });
  }

  @Get(":id")
  @ApiOkResponse({ type: FileResponseDto })
  @ApiNotFoundResponse({ description: "Archivo no encontrado" })
  async get(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string): Promise<FileResponseDto> {
    return toDto(await this.files.getForUser(user, id));
  }

  @Get(":id/download")
  @ApiProduces("application/octet-stream")
  @ApiOkResponse({ description: "Contenido binario del archivo" })
  @ApiForbiddenResponse({ description: "El archivo pertenece a otro usuario" })
  async download(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Res() res: Response,
  ): Promise<void> {
    const { file, content } = await this.files.downloadForUser(user, id);
    res.setHeader("Content-Type", file.mimeType);
    res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(file.originalName)}`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(content);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: "Archivo eliminado" })
  @ApiForbiddenResponse({ description: "El archivo pertenece a otro usuario" })
  async delete(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string): Promise<void> {
    await this.files.deleteForUser(user, id);
  }
}

function toDto(file: StoredFile): FileResponseDto {
  return Object.assign(new FileResponseDto(), {
    id: file.id,
    originalName: file.originalName,
    mimeType: file.mimeType,
    sizeBytes: file.sizeBytes,
    ownerId: file.ownerId,
    createdAt: file.createdAt.toISOString(),
  });
}

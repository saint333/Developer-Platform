import { Module } from "@nestjs/common";
import { AuditModule } from "../audit";
import { FILE_STORAGE } from "./infrastructure/file-storage";
import { LocalFileStorage } from "./infrastructure/local-file-storage";
import { FilesController } from "./files.controller";
import { FilesService } from "./files.service";

@Module({
  imports: [AuditModule],
  controllers: [FilesController],
  providers: [FilesService, LocalFileStorage, { provide: FILE_STORAGE, useExisting: LocalFileStorage }],
  exports: [FilesService],
})
export class FilesModule {}

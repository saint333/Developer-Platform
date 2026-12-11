import { defineModule } from "../contract.js";

export const filesManifest = defineModule({
  id: "files",
  name: "Archivos",
  description:
    "Subida, metadatos, descarga y borrado con validación de formato/tamaño y almacenamiento abstraído.",
  version: "0.1.0",
  category: "cross-cutting",
  status: "stable",
  dependencies: {
    required: [{ id: "audit" }],
  },
  backend: {
    nestModule: "FilesModule",
    files: [
      "apps/api/src/modules/files/dto/file.dto.ts",
      "apps/api/src/modules/files/files.controller.ts",
      "apps/api/src/modules/files/files.module.ts",
      "apps/api/src/modules/files/files.service.spec.ts",
      "apps/api/src/modules/files/files.service.ts",
      "apps/api/src/modules/files/index.ts",
      "apps/api/src/modules/files/infrastructure/file-storage.ts",
      "apps/api/src/modules/files/infrastructure/local-file-storage.ts",
    ],
    controllers: ["FilesController"],
    services: ["FilesService"],
    dtos: ["PaginatedFilesDto"],
  },
  database: {
    models: ["StoredFile"],
    relations: ["StoredFile → Organization", "StoredFile → User"],
    migrations: [
      "20261130004323_init_core",
      "20261204120000_add_multi_tenancy",
      "20261211130000_file_ownership_integrity",
    ],
  },
  security: {
    permissions: ["files.upload", "files.read", "files.delete"],
    policies: ["el propietario accede a sus archivos sin permiso global"],
    protectedResources: ["archivos"],
    authentication: "required",
    organizationContext: "required",
    isolation: "organization",
    tenancyModes: ["single", "multi"],
  },
  configuration: {
    envVars: [
      {
        name: "FILES_STORAGE_DIR",
        required: false,
        description: "Directorio de almacenamiento local; ./storage por defecto.",
      },
      {
        name: "FILES_MAX_SIZE_BYTES",
        required: false,
        description: "Tamaño máximo por archivo; 5 MiB por defecto.",
      },
    ],
  },
  quality: {
    unitTests: ["apps/api/src/modules/files/files.service.spec.ts"],
    docs: ["docs/modules/core.md"],
  },
});

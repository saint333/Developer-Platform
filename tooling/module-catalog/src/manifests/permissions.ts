import { defineModule } from "../contract.js";

export const permissionsManifest = defineModule({
  id: "permissions",
  name: "Permisos",
  description: "Catálogo de permisos con formato recurso.acción (AGENTS §11).",
  version: "0.1.0",
  category: "core",
  status: "stable",
  dependencies: {
    required: [{ id: "audit" }],
  },
  backend: {
    nestModule: "PermissionsModule",
    files: [
      "apps/api/src/modules/permissions/dto/permission.dto.ts",
      "apps/api/src/modules/permissions/index.ts",
      "apps/api/src/modules/permissions/permissions.controller.ts",
      "apps/api/src/modules/permissions/permissions.module.ts",
      "apps/api/src/modules/permissions/permissions.service.ts",
    ],
    controllers: ["PermissionsController"],
    services: ["PermissionsService"],
    dtos: ["CreatePermissionDto"],
  },
  database: {
    models: ["Permission"],
    relations: ["Permission → RolePermission"],
    migrations: ["20261130004323_init_core"],
  },
  security: {
    permissions: ["roles.read", "roles.manage", "permissions.create"],
    protectedResources: ["catálogo de permisos"],
    authentication: "required",
    organizationContext: "required",
    isolation: "organization",
    tenancyModes: ["single", "multi"],
  },
  quality: {
    docs: ["docs/modules/core.md"],
  },
});

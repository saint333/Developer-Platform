import { defineModule } from "../contract.js";

export const usersManifest = defineModule({
  id: "users",
  name: "Usuarios",
  description:
    "Perfil propio y administración de usuarios, con identidad global y escritura acotada a la organización.",
  version: "0.1.0",
  category: "core",
  status: "stable",
  dependencies: {
    required: [{ id: "audit" }],
  },
  backend: {
    nestModule: "UsersModule",
    files: [
      "apps/api/src/modules/users/dto/user-input.dto.ts",
      "apps/api/src/modules/users/dto/user-response.dto.ts",
      "apps/api/src/modules/users/index.ts",
      "apps/api/src/modules/users/users.controller.ts",
      "apps/api/src/modules/users/users.module.ts",
      "apps/api/src/modules/users/users.service.spec.ts",
      "apps/api/src/modules/users/users.service.ts",
    ],
    controllers: ["UsersController"],
    services: ["UsersService"],
    dtos: ["CreateUserDto", "UpdateUserDto", "UpdateUserStatusDto", "UpdateProfileDto"],
  },
  database: {
    models: ["User", "UserRole"],
    relations: ["User → UserRole", "User → OrganizationMember"],
    migrations: ["20261130004323_init_core", "20261204120000_add_multi_tenancy"],
  },
  security: {
    permissions: ["users.read", "users.create", "users.update"],
    protectedResources: ["usuarios"],
    authentication: "required",
    organizationContext: "required",
    isolation: "organization",
    tenancyModes: ["single", "multi"],
  },
  quality: {
    unitTests: ["apps/api/src/modules/users/users.service.spec.ts"],
    docs: ["docs/modules/core.md"],
  },
});

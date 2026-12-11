import { defineModule } from "../contract.js";

export const rolesManifest = defineModule({
  id: "roles",
  name: "Roles",
  description: "Roles configurables en datos, permisos por rol y asignación a usuarios.",
  version: "0.1.0",
  category: "core",
  status: "stable",
  dependencies: {
    required: [{ id: "audit" }, { id: "permissions" }, { id: "users" }],
  },
  backend: {
    nestModule: "RolesModule",
    files: [
      "apps/api/src/modules/roles/dto/role.dto.ts",
      "apps/api/src/modules/roles/index.ts",
      "apps/api/src/modules/roles/roles.controller.ts",
      "apps/api/src/modules/roles/roles.module.ts",
      "apps/api/src/modules/roles/roles.service.spec.ts",
      "apps/api/src/modules/roles/roles.service.ts",
    ],
    controllers: ["RolesController"],
    services: ["RolesService"],
    dtos: ["CreateRoleDto", "UpdateRoleDto", "SetPermissionsDto"],
  },
  database: {
    models: ["Role", "RolePermission"],
    relations: ["Role → RolePermission", "Role → UserRole", "Role → Organization"],
    migrations: ["20261130004323_init_core", "20261211120000_org_scoped_roles"],
  },
  security: {
    permissions: ["roles.read", "roles.manage"],
    roles: ["SUPER_ADMIN", "ADMIN", "MANAGER", "VIEWER"],
    protectedResources: ["roles y permisos asignados"],
    authentication: "required",
    organizationContext: "required",
    isolation: "organization",
    tenancyModes: ["single", "multi"],
  },
  quality: {
    unitTests: ["apps/api/src/modules/roles/roles.service.spec.ts"],
    docs: ["docs/modules/core.md"],
  },
});

import { defineModule } from "../contract.js";

export const auditManifest = defineModule({
  id: "audit",
  name: "Auditoría",
  description: "Registro de acciones sensibles, con organización cuando la acción pertenece a una.",
  version: "0.1.0",
  category: "cross-cutting",
  status: "stable",
  dependencies: {},
  backend: {
    nestModule: "AuditModule",
    files: [
      "apps/api/src/modules/audit/audit.controller.ts",
      "apps/api/src/modules/audit/audit.module.ts",
      "apps/api/src/modules/audit/audit.service.ts",
      "apps/api/src/modules/audit/dto/audit-log-response.dto.ts",
      "apps/api/src/modules/audit/index.ts",
    ],
    controllers: ["AuditController"],
    services: ["AuditService"],
  },
  database: {
    models: ["AuditLog"],
    relations: ["AuditLog → Organization"],
    migrations: ["20261130004323_init_core", "20261204120000_add_multi_tenancy"],
  },
  security: {
    permissions: ["audit.read"],
    policies: ["registro inmutable", "organizationId nulo solo en eventos sin organización"],
    protectedResources: ["registro de auditoría"],
    authentication: "required",
    organizationContext: "optional",
    isolation: "organization",
    tenancyModes: ["single", "multi"],
  },
  quality: {
    docs: ["docs/modules/core.md"],
  },
});

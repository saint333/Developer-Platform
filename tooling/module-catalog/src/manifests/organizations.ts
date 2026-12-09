import { defineModule } from "../contract.js";

export const organizationsManifest = defineModule({
  id: "organizations",
  name: "Organizaciones",
  description:
    "Organizaciones, membresías y contexto de tenancy, incluido el descubrimiento previo a elegir organización.",
  version: "0.1.0",
  category: "core",
  status: "stable",
  dependencies: {},
  backend: {
    nestModule: "OrganizationsModule",
    files: [
      "apps/api/src/modules/organizations/organization-context.service.ts",
      "apps/api/src/modules/organizations/organizations.controller.ts",
      "apps/api/src/modules/organizations/organizations.module.ts",
    ],
    controllers: ["OrganizationsController"],
    services: ["OrganizationContextService"],
  },
  frontend: {
    components: ["OrganizationSelector"],
  },
  database: {
    models: ["Organization", "OrganizationMember"],
    relations: ["Organization → OrganizationMember", "OrganizationMember → User"],
    migrations: ["20261204120000_add_multi_tenancy"],
  },
  security: {
    policies: [
      "X-Organization-Id validada contra membresía ACTIVE",
      "identidad sin organización solo para descubrimiento",
    ],
    protectedResources: ["organizaciones y membresías"],
    authentication: "required",
    organizationContext: "optional",
    isolation: "organization",
    tenancyModes: ["single", "multi"],
  },
  configuration: {
    envVars: [
      {
        name: "TENANCY_MODE",
        required: false,
        description:
          "single o multi; en multi la cabecera de organización es obligatoria (ADR 026).",
      },
    ],
  },
  quality: {
    conditionalIntegrationTests: [
      {
        file: "apps/api/src/modules/organizations/organization-isolation.integration.spec.ts",
        requiresModules: [
          "auth",
          "categories",
          "customers",
          "inventory",
          "products",
          "purchases",
          "reports",
          "sales",
          "suppliers",
          "users",
          "warehouses",
        ],
      },
    ],
    docs: [
      "docs/decisions/026-multiempresa.md",
      "docs/decisions/027-arranque-contexto-organizacion.md",
    ],
  },
});

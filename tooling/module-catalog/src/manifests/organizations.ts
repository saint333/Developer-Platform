import { defineModule } from "../contract.js";

export const organizationsManifest = defineModule({
  id: "organizations",
  name: "Organizaciones",
  description:
    "Organizaciones, membresías y contexto de tenancy, incluido el descubrimiento previo a elegir organización.",
  version: "0.1.0",
  category: "core",
  status: "stable",
  dependencies: {
    required: [{ id: "audit" }],
  },
  backend: {
    nestModule: "OrganizationsModule",
    files: [
      "apps/api/src/modules/organizations/dto/organization.dto.ts",
      "apps/api/src/modules/organizations/organization-context.service.ts",
      "apps/api/src/modules/organizations/organizations.controller.ts",
      "apps/api/src/modules/organizations/organizations.module.ts",
      "apps/api/src/modules/organizations/organizations.service.ts",
    ],
    controllers: ["OrganizationsController"],
    services: ["OrganizationContextService", "OrganizationsService"],
    dtos: [
      "CreateOrganizationDto",
      "UpdateOrganizationDto",
      "AddOrganizationMemberDto",
      "OrganizationResponseDto",
      "OrganizationMemberResponseDto",
    ],
  },
  frontend: {},
  database: {
    models: ["Organization", "OrganizationMember"],
    relations: ["Organization → OrganizationMember", "OrganizationMember → User"],
    migrations: ["20261204120000_add_multi_tenancy"],
  },
  security: {
    permissions: ["organizations.read", "organizations.manage", "organizations.admin"],
    policies: [
      "X-Organization-Id validada contra membresía ACTIVE",
      "identidad sin organización solo para descubrimiento",
      "organizations.admin reservado a la plataforma",
      "no se suspende la propia membresía ni se retira el último miembro activo",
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
          "variants",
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

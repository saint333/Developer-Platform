import { defineModule } from "../contract.js";

export const customersManifest = defineModule({
  id: "customers",
  name: "Clientes",
  description:
    "Clientes con código único, documento fiscal indexado y búsqueda por nombre, código o documento (ADR 021).",
  version: "0.1.0",
  category: "business",
  status: "stable",
  dependencies: {
    required: [{ id: "audit" }],
  },
  backend: {
    nestModule: "CustomersModule",
    files: [
      "apps/api/src/modules/customers/customers.controller.ts",
      "apps/api/src/modules/customers/customers.integration.spec.ts",
      "apps/api/src/modules/customers/customers.module.ts",
      "apps/api/src/modules/customers/customers.service.spec.ts",
      "apps/api/src/modules/customers/customers.service.ts",
      "apps/api/src/modules/customers/dto/customer-input.dto.ts",
      "apps/api/src/modules/customers/dto/customer-response.dto.ts",
      "apps/api/src/modules/customers/index.ts",
    ],
    controllers: ["CustomersController"],
    services: ["CustomersService"],
    dtos: [
      "CreateCustomerDto",
      "UpdateCustomerDto",
      "UpdateCustomerStatusDto",
      "PaginatedCustomersDto",
    ],
  },
  frontend: {
    files: [
      "apps/web/features/customers/api.ts",
      "apps/web/features/customers/customer-form.test.tsx",
      "apps/web/features/customers/customer-form.tsx",
      "apps/web/features/customers/customer-manager.tsx",
      "apps/web/features/customers/types.ts",
    ],
    routes: [{ path: "/customers", page: "apps/web/app/(commerce)/customers/page.tsx" }],
    components: ["CustomerForm", "CustomerManager"],
    services: ["apps/web/features/customers/api.ts"],
    navigation: [{ label: "Clientes", href: "/customers", shell: "commerce", icon: "Users" }],
  },
  database: {
    models: ["Customer"],
    relations: ["Customer → Sale"],
    migrations: ["20261202233346_add_customers"],
    constraints: ["(organization_id, code) único", "(organization_id, id) clave compuesta"],
  },
  security: {
    permissions: ["customers.read", "customers.create", "customers.update"],
    protectedResources: ["clientes"],
    authentication: "required",
    organizationContext: "required",
    isolation: "organization",
    tenancyModes: ["single", "multi"],
  },
  quality: {
    unitTests: ["apps/api/src/modules/customers/customers.service.spec.ts"],
    integrationTests: ["apps/api/src/modules/customers/customers.integration.spec.ts"],
    docs: ["docs/modules/customers.md"],
  },
});

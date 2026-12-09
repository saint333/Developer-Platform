import { defineModule } from "../contract.js";

export const suppliersManifest = defineModule({
  id: "suppliers",
  name: "Proveedores",
  description: "Proveedores con código único, contacto, documento fiscal y estado (ADR 022).",
  version: "0.1.0",
  category: "business",
  status: "stable",
  dependencies: {
    required: [{ id: "audit" }],
  },
  backend: {
    nestModule: "SuppliersModule",
    files: ["apps/api/src/modules/suppliers"],
    controllers: ["SuppliersController"],
    services: ["SuppliersService"],
    dtos: [
      "CreateSupplierDto",
      "UpdateSupplierDto",
      "UpdateSupplierStatusDto",
      "PaginatedSuppliersDto",
    ],
  },
  frontend: {
    routes: [{ path: "/suppliers", page: "apps/web/app/(commerce)/suppliers/page.tsx" }],
    components: ["SupplierForm", "SupplierManager"],
    services: ["apps/web/features/suppliers/api.ts"],
    navigation: [{ label: "Proveedores", href: "/suppliers", shell: "commerce" }],
  },
  database: {
    models: ["Supplier"],
    relations: ["Supplier → Purchase"],
    migrations: ["20261202234021_add_suppliers"],
    constraints: ["(organization_id, code) único", "(organization_id, id) clave compuesta"],
  },
  security: {
    permissions: ["suppliers.read", "suppliers.create", "suppliers.update"],
    protectedResources: ["proveedores"],
    authentication: "required",
    organizationContext: "required",
    isolation: "organization",
    tenancyModes: ["single", "multi"],
  },
  quality: {
    unitTests: ["apps/api/src/modules/suppliers/suppliers.service.spec.ts"],
    integrationTests: ["apps/api/src/modules/suppliers/suppliers.integration.spec.ts"],
    docs: ["docs/modules/suppliers.md"],
  },
});

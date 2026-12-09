import { defineModule } from "../contract.js";

export const salesManifest = defineModule({
  id: "sales",
  name: "Ventas",
  description:
    "Ventas con cliente opcional y confirmación atómica que descuenta stock rechazando saldo negativo (ADR 024).",
  version: "0.1.0",
  category: "business",
  status: "stable",
  dependencies: {
    required: [
      { id: "audit" },
      { id: "customers" },
      { id: "inventory" },
      { id: "products" },
      { id: "warehouses" },
    ],
  },
  backend: {
    nestModule: "SalesModule",
    files: ["apps/api/src/modules/sales"],
    controllers: ["SalesController"],
    services: ["SalesService"],
    dtos: ["CreateSaleDto", "UpdateSaleDto", "SaleLineDto", "PaginatedSalesDto", "SalesSummaryDto"],
  },
  frontend: {
    routes: [{ path: "/sales", page: "apps/web/app/(commerce)/sales/page.tsx" }],
    components: ["SaleForm", "SaleManager"],
    services: ["apps/web/features/sales/api.ts"],
    navigation: [{ label: "Ventas", href: "/sales", shell: "commerce" }],
  },
  database: {
    models: ["Sale", "SaleLine"],
    relations: ["Sale → Customer", "Sale → Warehouse", "Sale → SaleLine"],
    migrations: ["20261202235336_add_sales"],
    constraints: ["DRAFT → CONFIRMED/CANCELLED", "(organization_id, id) clave compuesta"],
  },
  security: {
    permissions: ["sales.read", "sales.create", "sales.update", "sales.confirm"],
    policies: ["la confirmación descuenta stock y rechaza saldo negativo en transacción"],
    protectedResources: ["ventas"],
    authentication: "required",
    organizationContext: "required",
    isolation: "organization",
    tenancyModes: ["single", "multi"],
  },
  quality: {
    unitTests: ["apps/api/src/modules/sales/sales.service.spec.ts"],
    integrationTests: ["apps/api/src/modules/sales/sales.integration.spec.ts"],
    docs: ["docs/modules/sales.md", "docs/decisions/024-sales.md"],
  },
});

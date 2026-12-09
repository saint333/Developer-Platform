import { defineModule } from "../contract.js";

export const purchasesManifest = defineModule({
  id: "purchases",
  name: "Compras",
  description:
    "Compras en borrador con recepción atómica e idempotente que genera entradas de inventario (ADR 023).",
  version: "0.1.0",
  category: "business",
  status: "stable",
  dependencies: {
    required: [
      { id: "audit" },
      { id: "inventory" },
      { id: "products" },
      { id: "suppliers" },
      { id: "warehouses" },
    ],
  },
  backend: {
    nestModule: "PurchasesModule",
    files: [
      "apps/api/src/modules/purchases/dto/purchase-input.dto.ts",
      "apps/api/src/modules/purchases/dto/purchase-response.dto.ts",
      "apps/api/src/modules/purchases/index.ts",
      "apps/api/src/modules/purchases/purchases.controller.ts",
      "apps/api/src/modules/purchases/purchases.integration.spec.ts",
      "apps/api/src/modules/purchases/purchases.module.ts",
      "apps/api/src/modules/purchases/purchases.service.spec.ts",
      "apps/api/src/modules/purchases/purchases.service.ts",
    ],
    controllers: ["PurchasesController"],
    services: ["PurchasesService"],
    dtos: [
      "CreatePurchaseDto",
      "UpdatePurchaseDto",
      "PurchaseLineDto",
      "PaginatedPurchasesDto",
      "PurchasesSummaryDto",
    ],
  },
  frontend: {
    files: [
      "apps/web/features/purchases/api.ts",
      "apps/web/features/purchases/purchase-form.test.tsx",
      "apps/web/features/purchases/purchase-form.tsx",
      "apps/web/features/purchases/purchase-manager.tsx",
      "apps/web/features/purchases/types.ts",
    ],
    routes: [{ path: "/purchases", page: "apps/web/app/(commerce)/purchases/page.tsx" }],
    components: ["PurchaseForm", "PurchaseManager"],
    services: ["apps/web/features/purchases/api.ts"],
    navigation: [{ label: "Compras", href: "/purchases", shell: "commerce", icon: "ShoppingCart" }],
  },
  database: {
    models: ["Purchase", "PurchaseLine"],
    relations: ["Purchase → Supplier", "Purchase → Warehouse", "Purchase → PurchaseLine"],
    migrations: ["20261202234619_add_purchases"],
    constraints: ["DRAFT → RECEIVED/CANCELLED", "(organization_id, id) clave compuesta"],
  },
  security: {
    permissions: ["purchases.read", "purchases.create", "purchases.update", "purchases.receive"],
    policies: ["la recepción no deja estado parcial y es idempotente"],
    protectedResources: ["compras"],
    authentication: "required",
    organizationContext: "required",
    isolation: "organization",
    tenancyModes: ["single", "multi"],
  },
  quality: {
    unitTests: ["apps/api/src/modules/purchases/purchases.service.spec.ts"],
    integrationTests: ["apps/api/src/modules/purchases/purchases.integration.spec.ts"],
    docs: ["docs/modules/purchases.md", "docs/decisions/023-purchases.md"],
  },
});

import { defineModule } from "../contract.js";

export const inventoryManifest = defineModule({
  id: "inventory",
  name: "Inventario",
  description:
    "Movimientos IN/OUT/ADJUSTMENT con saldo derivado, rechazo de saldo negativo e idempotencia (ADR 014).",
  version: "0.1.0",
  category: "business",
  status: "stable",
  dependencies: {
    required: [{ id: "audit" }, { id: "products" }, { id: "warehouses" }],
  },
  backend: {
    nestModule: "InventoryModule",
    files: [
      "apps/api/src/modules/inventory/dto/inventory-response.dto.ts",
      "apps/api/src/modules/inventory/dto/movement-input.dto.ts",
      "apps/api/src/modules/inventory/index.ts",
      "apps/api/src/modules/inventory/inventory.controller.ts",
      "apps/api/src/modules/inventory/inventory.integration.spec.ts",
      "apps/api/src/modules/inventory/inventory.module.ts",
      "apps/api/src/modules/inventory/inventory.service.spec.ts",
      "apps/api/src/modules/inventory/inventory.service.ts",
    ],
    controllers: ["InventoryController"],
    services: ["InventoryService"],
    dtos: ["CreateMovementDto", "PaginatedMovementsDto", "StockSummaryDto"],
  },
  frontend: {
    files: [
      "apps/web/features/inventory/movement-form.tsx",
      "apps/web/features/inventory/movement-form.test.tsx",
    ],
    shared: [
      "apps/web/features/inventory/api.ts",
      "apps/web/features/inventory/types.ts",
    ],
    routes: [{ path: "/inventory/movements", page: "apps/web/app/inventory/movements/page.tsx" }],
    components: ["MovementForm"],
    services: ["apps/web/features/inventory/api.ts"],
    navigation: [{ label: "Movimientos", href: "/inventory/movements", shell: "inventory", icon: "ArrowLeftRight" }],
  },
  database: {
    models: ["InventoryMovement"],
    relations: ["InventoryMovement → Product", "InventoryMovement → Warehouse"],
    migrations: ["20261202011435_add_inventory"],
    indexes: ["(organization_id, product_id, warehouse_id)"],
    constraints: [
      "idempotency_key único por organización",
      "sin columna de stock: el saldo se deriva de los movimientos",
    ],
  },
  security: {
    permissions: ["inventory.read", "inventory.create_movement"],
    policies: ["confirmaciones en transacción Serializable", "movimientos inmutables"],
    protectedResources: ["existencias y movimientos"],
    authentication: "required",
    organizationContext: "required",
    isolation: "organization",
    tenancyModes: ["single", "multi"],
  },
  quality: {
    unitTests: ["apps/api/src/modules/inventory/inventory.service.spec.ts"],
    integrationTests: ["apps/api/src/modules/inventory/inventory.integration.spec.ts"],
    docs: ["docs/modules/inventory.md", "docs/decisions/014-phase-4-inventory.md"],
  },
});

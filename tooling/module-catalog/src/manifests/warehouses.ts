import { defineModule } from "../contract.js";

export const warehousesManifest = defineModule({
  id: "warehouses",
  name: "Almacenes",
  description: "Almacenes donde se registran los movimientos de inventario.",
  version: "0.1.0",
  category: "business",
  status: "stable",
  dependencies: {
    required: [{ id: "audit" }],
  },
  backend: {
    nestModule: "WarehousesModule",
    files: [
      "apps/api/src/modules/warehouses/dto/warehouse-input.dto.ts",
      "apps/api/src/modules/warehouses/dto/warehouse-response.dto.ts",
      "apps/api/src/modules/warehouses/index.ts",
      "apps/api/src/modules/warehouses/warehouses.controller.ts",
      "apps/api/src/modules/warehouses/warehouses.module.ts",
      "apps/api/src/modules/warehouses/warehouses.service.ts",
    ],
    controllers: ["WarehousesController"],
    services: ["WarehousesService"],
    dtos: [
      "CreateWarehouseDto",
      "UpdateWarehouseDto",
      "UpdateWarehouseStatusDto",
      "PaginatedWarehousesDto",
    ],
  },
  frontend: {
    files: [
      "apps/web/features/inventory/warehouse-manager.tsx",
    ],
    shared: [
      "apps/web/features/inventory/api.ts",
      "apps/web/features/inventory/types.ts",
    ],
    routes: [{ path: "/inventory/warehouses", page: "apps/web/app/inventory/warehouses/page.tsx" }],
    components: ["WarehouseManager"],
    services: ["apps/web/features/inventory/api.ts"],
    navigation: [{ label: "Almacenes", href: "/inventory/warehouses", shell: "inventory", icon: "Warehouse" }],
  },
  database: {
    models: ["Warehouse"],
    relations: ["Warehouse → InventoryMovement", "Warehouse → Purchase", "Warehouse → Sale"],
    migrations: ["20261202011435_add_inventory"],
    constraints: ["(organization_id, code) único", "(organization_id, id) clave compuesta"],
  },
  security: {
    permissions: ["warehouses.read", "warehouses.create", "warehouses.update"],
    protectedResources: ["almacenes"],
    authentication: "required",
    organizationContext: "required",
    isolation: "organization",
    tenancyModes: ["single", "multi"],
  },
  quality: {
    integrationTests: ["apps/api/src/modules/inventory/inventory.integration.spec.ts"],
    docs: ["docs/modules/inventory.md"],
  },
});

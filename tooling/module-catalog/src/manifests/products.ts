import { defineModule } from "../contract.js";

export const productsManifest = defineModule({
  id: "products",
  name: "Productos",
  description: "Productos del catálogo con SKU único, precio, coste, categoría y estado.",
  version: "0.1.0",
  category: "business",
  status: "stable",
  dependencies: {
    required: [{ id: "audit" }, { id: "categories" }],
  },
  backend: {
    nestModule: "ProductsModule",
    files: ["apps/api/src/modules/products"],
    controllers: ["ProductsController"],
    services: ["ProductsService"],
    dtos: [
      "CreateProductDto",
      "UpdateProductDto",
      "UpdateProductStatusDto",
      "PaginatedProductsDto",
    ],
  },
  frontend: {
    routes: [{ path: "/catalog/products", page: "apps/web/app/catalog/products/page.tsx" }],
    components: ["ProductForm", "ProductManager"],
    services: ["apps/web/features/catalog/api.ts"],
    navigation: [{ label: "Productos", href: "/catalog/products", shell: "catalog" }],
  },
  database: {
    models: ["Product"],
    relations: ["Product → Category", "Product → ProductVariant", "Product → InventoryMovement"],
    migrations: ["20261201025739_add_catalog"],
    constraints: ["(organization_id, sku) único", "(organization_id, id) clave compuesta"],
  },
  security: {
    permissions: ["products.read", "products.create", "products.update"],
    protectedResources: ["productos"],
    authentication: "required",
    organizationContext: "required",
    isolation: "organization",
    tenancyModes: ["single", "multi"],
  },
  quality: {
    unitTests: ["apps/api/src/modules/products/products.service.spec.ts"],
    docs: ["docs/modules/catalog.md"],
  },
});

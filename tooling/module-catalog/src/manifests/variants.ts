import { defineModule } from "../contract.js";

export const variantsManifest = defineModule({
  id: "variants",
  name: "Variantes",
  description:
    "Variantes de producto con SKU global y precio opcional que hereda el del producto (ADR 020).",
  version: "0.1.0",
  category: "business",
  status: "stable",
  dependencies: {
    required: [{ id: "audit" }, { id: "products" }],
  },
  backend: {
    nestModule: "VariantsModule",
    files: ["apps/api/src/modules/variants"],
    controllers: ["VariantsController"],
    services: ["VariantsService"],
    dtos: [
      "CreateVariantDto",
      "UpdateVariantDto",
      "UpdateVariantStatusDto",
      "PaginatedVariantsDto",
    ],
  },
  frontend: {
    routes: [{ path: "/catalog/variants", page: "apps/web/app/catalog/variants/page.tsx" }],
    components: ["VariantForm", "VariantManager"],
    services: ["apps/web/features/catalog/variants-api.ts"],
    navigation: [{ label: "Variantes", href: "/catalog/variants", shell: "catalog" }],
  },
  database: {
    models: ["ProductVariant"],
    relations: ["ProductVariant → Product"],
    migrations: ["20261202232226_add_product_variants", "20261204130000_variants_cascade_product"],
    constraints: ["sku único global", "(organization_id, product_id) clave foránea compuesta"],
  },
  security: {
    permissions: ["variants.read", "variants.create", "variants.update"],
    protectedResources: ["variantes de producto"],
    authentication: "required",
    organizationContext: "required",
    isolation: "organization",
    tenancyModes: ["single", "multi"],
  },
  quality: {
    unitTests: ["apps/api/src/modules/variants/variants.service.spec.ts"],
    integrationTests: ["apps/api/src/modules/variants/variants.integration.spec.ts"],
    docs: ["docs/decisions/020-product-variants.md"],
  },
});

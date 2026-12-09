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
    files: [
      "apps/api/src/modules/variants/dto/variant-input.dto.ts",
      "apps/api/src/modules/variants/dto/variant-response.dto.ts",
      "apps/api/src/modules/variants/index.ts",
      "apps/api/src/modules/variants/variants.controller.ts",
      "apps/api/src/modules/variants/variants.integration.spec.ts",
      "apps/api/src/modules/variants/variants.module.ts",
      "apps/api/src/modules/variants/variants.service.spec.ts",
      "apps/api/src/modules/variants/variants.service.ts",
    ],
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
    files: [
      "apps/web/features/catalog/variant-form.tsx",
      "apps/web/features/catalog/variant-form.test.tsx",
      "apps/web/features/catalog/variant-manager.tsx",
      "apps/web/features/catalog/variants-api.ts",
      "apps/web/features/catalog/variants-types.ts",
    ],
    shared: [
      "apps/web/features/catalog/api.ts",
      "apps/web/features/catalog/types.ts",
    ],
    routes: [{ path: "/catalog/variants", page: "apps/web/app/catalog/variants/page.tsx" }],
    components: ["VariantForm", "VariantManager"],
    services: ["apps/web/features/catalog/variants-api.ts"],
    navigation: [{ label: "Variantes", href: "/catalog/variants", shell: "catalog", icon: "Layers" }],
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

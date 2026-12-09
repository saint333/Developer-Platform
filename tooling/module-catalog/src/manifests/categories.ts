import { defineModule } from "../contract.js";

export const categoriesManifest = defineModule({
  id: "categories",
  name: "Categorías",
  description: "Categorías del catálogo con slug único, estado y aislamiento por organización.",
  version: "0.1.0",
  category: "business",
  status: "stable",
  dependencies: {
    required: [{ id: "audit" }],
  },
  backend: {
    nestModule: "CategoriesModule",
    files: ["apps/api/src/modules/categories"],
    controllers: ["CategoriesController"],
    services: ["CategoriesService"],
    dtos: [
      "CreateCategoryDto",
      "UpdateCategoryDto",
      "UpdateCategoryStatusDto",
      "PaginatedCategoriesDto",
    ],
  },
  frontend: {
    routes: [{ path: "/catalog/categories", page: "apps/web/app/catalog/categories/page.tsx" }],
    components: ["CategoryForm", "CategoryManager"],
    services: ["apps/web/features/catalog/api.ts"],
    navigation: [{ label: "Categorías", href: "/catalog/categories", shell: "catalog" }],
  },
  database: {
    models: ["Category"],
    relations: ["Category → Product"],
    migrations: ["20261201025739_add_catalog"],
    constraints: ["(organization_id, slug) único", "(organization_id, id) clave compuesta"],
  },
  security: {
    permissions: ["categories.read", "categories.create", "categories.update"],
    protectedResources: ["categorías"],
    authentication: "required",
    organizationContext: "required",
    isolation: "organization",
    tenancyModes: ["single", "multi"],
  },
  quality: {
    unitTests: ["apps/api/src/modules/categories/categories.service.spec.ts"],
    docs: ["docs/modules/catalog.md"],
  },
});

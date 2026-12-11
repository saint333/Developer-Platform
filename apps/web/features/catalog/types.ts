import type { ApiSchema } from "@saint333/api-client";

/**
 * Contrato HTTP del catálogo: fuente única en `packages/api-client` (OpenAPI).
 * Solo se declaran aquí tipos de interfaz que no pertenecen al contrato.
 */
export type Category = ApiSchema["CategoryResponseDto"];
export type ProductCategory = ApiSchema["ProductCategoryDto"];
export type Product = ApiSchema["ProductResponseDto"];

export type Paginated<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
};

export type CategoryInput = ApiSchema["CreateCategoryDto"];
export type ProductInput = ApiSchema["CreateProductDto"];

import type { ApiRequest } from "../api/client";
import type {
  Category,
  CategoryInput,
  Paginated,
  Product,
  ProductInput,
} from "./types";

type ListParams = {
  page?: number;
  pageSize?: number;
  search?: string;
  isActive?: boolean;
  categoryId?: string;
};

export function listCategories(
  request: ApiRequest,
  params: ListParams = {},
): Promise<Paginated<Category>> {
  return request<Paginated<Category>>(`/categories?${buildQuery(params)}`);
}

export function createCategory(request: ApiRequest, input: CategoryInput): Promise<Category> {
  return request<Category>("/categories", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateCategory(
  request: ApiRequest,
  id: string,
  input: CategoryInput,
): Promise<Category> {
  return request<Category>(`/categories/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function updateCategoryStatus(
  request: ApiRequest,
  id: string,
  isActive: boolean,
): Promise<Category> {
  return request<Category>(`/categories/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  });
}

export function listProducts(
  request: ApiRequest,
  params: ListParams = {},
): Promise<Paginated<Product>> {
  return request<Paginated<Product>>(`/products?${buildQuery(params)}`);
}

export function createProduct(request: ApiRequest, input: ProductInput): Promise<Product> {
  return request<Product>("/products", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateProduct(
  request: ApiRequest,
  id: string,
  input: ProductInput,
): Promise<Product> {
  return request<Product>(`/products/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function updateProductStatus(
  request: ApiRequest,
  id: string,
  isActive: boolean,
): Promise<Product> {
  return request<Product>(`/products/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  });
}

export function buildQuery(
  params: Record<string, string | number | boolean | undefined>,
): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    const isEmpty = typeof value === "string" && value.length === 0;
    if (!isEmpty && value !== undefined) {
      query.set(key, String(value));
    }
  }
  return query.toString();
}

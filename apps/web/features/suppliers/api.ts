import type { ApiRequest } from "../api/client";
import { buildQuery } from "../catalog/api";
import type { Paginated } from "../catalog/types";
import type { Supplier, SupplierInput } from "./types";

type ListSuppliersParams = {
  page?: number;
  pageSize?: number;
  search?: string;
  isActive?: boolean;
};

export function listSuppliers(
  request: ApiRequest,
  params: ListSuppliersParams = {},
): Promise<Paginated<Supplier>> {
  return request<Paginated<Supplier>>(`/suppliers?${buildQuery(params)}`);
}

export function createSupplier(request: ApiRequest, input: SupplierInput): Promise<Supplier> {
  return request<Supplier>("/suppliers", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateSupplier(
  request: ApiRequest,
  id: string,
  input: SupplierInput,
): Promise<Supplier> {
  return request<Supplier>(`/suppliers/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function updateSupplierStatus(
  request: ApiRequest,
  id: string,
  isActive: boolean,
): Promise<Supplier> {
  return request<Supplier>(`/suppliers/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  });
}

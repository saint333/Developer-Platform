import type { ApiRequest } from "../api/client";
import { buildQuery } from "./api";
import type { Paginated } from "./types";
import type { Variant, VariantInput, VariantUpdateInput } from "./variants-types";

type ListVariantsParams = {
  page?: number;
  pageSize?: number;
  productId?: string;
  isActive?: boolean;
};

export function listVariants(
  request: ApiRequest,
  params: ListVariantsParams = {},
): Promise<Paginated<Variant>> {
  return request<Paginated<Variant>>(`/variants?${buildQuery(params)}`);
}

export function createVariant(request: ApiRequest, input: VariantInput): Promise<Variant> {
  return request<Variant>("/variants", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateVariant(
  request: ApiRequest,
  id: string,
  input: VariantUpdateInput,
): Promise<Variant> {
  return request<Variant>(`/variants/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function updateVariantStatus(
  request: ApiRequest,
  id: string,
  isActive: boolean,
): Promise<Variant> {
  return request<Variant>(`/variants/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  });
}

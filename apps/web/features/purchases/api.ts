import type { ApiRequest } from "../api/client";
import { buildQuery } from "../catalog/api";
import type { Paginated } from "../catalog/types";
import type { Purchase, PurchaseInput, PurchaseStatus, PurchaseUpdateInput } from "./types";

type ListPurchasesParams = {
  page?: number;
  pageSize?: number;
  status?: PurchaseStatus;
  supplierId?: string;
};

export function listPurchases(
  request: ApiRequest,
  params: ListPurchasesParams = {},
): Promise<Paginated<Purchase>> {
  return request<Paginated<Purchase>>(`/purchases?${buildQuery(params)}`);
}

export function createPurchase(request: ApiRequest, input: PurchaseInput): Promise<Purchase> {
  return request<Purchase>("/purchases", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updatePurchase(
  request: ApiRequest,
  id: string,
  input: PurchaseUpdateInput,
): Promise<Purchase> {
  return request<Purchase>(`/purchases/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function receivePurchase(request: ApiRequest, id: string): Promise<Purchase> {
  return request<Purchase>(`/purchases/${id}/receive`, { method: "POST" });
}

export function cancelPurchase(request: ApiRequest, id: string): Promise<Purchase> {
  return request<Purchase>(`/purchases/${id}/cancel`, { method: "POST" });
}

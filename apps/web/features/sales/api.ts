import type { ApiRequest } from "../api/client";
import { buildQuery } from "../catalog/api";
import type { Paginated } from "../catalog/types";
import type { Sale, SaleInput, SaleStatus, SaleUpdateInput } from "./types";

type ListSalesParams = {
  page?: number;
  pageSize?: number;
  status?: SaleStatus;
  customerId?: string;
};

export function listSales(
  request: ApiRequest,
  params: ListSalesParams = {},
): Promise<Paginated<Sale>> {
  return request<Paginated<Sale>>(`/sales?${buildQuery(params)}`);
}

export function createSale(request: ApiRequest, input: SaleInput): Promise<Sale> {
  return request<Sale>("/sales", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateSale(request: ApiRequest, id: string, input: SaleUpdateInput): Promise<Sale> {
  return request<Sale>(`/sales/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function confirmSale(request: ApiRequest, id: string): Promise<Sale> {
  return request<Sale>(`/sales/${id}/confirm`, { method: "POST" });
}

export function cancelSale(request: ApiRequest, id: string): Promise<Sale> {
  return request<Sale>(`/sales/${id}/cancel`, { method: "POST" });
}

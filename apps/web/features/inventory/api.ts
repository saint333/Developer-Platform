import type { ApiRequest } from "../api/client";
import type { Movement, MovementInput, Paginated, StockRow, Warehouse, WarehouseInput } from "./types";

export function listWarehouses(
  request: ApiRequest,
  params: { page: number; pageSize: number; search?: string },
): Promise<Paginated<Warehouse>> {
  return request<Paginated<Warehouse>>(`/warehouses?${buildQuery(params)}`);
}

export function createWarehouse(request: ApiRequest, input: WarehouseInput): Promise<Warehouse> {
  return request<Warehouse>("/warehouses", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateWarehouseStatus(
  request: ApiRequest,
  id: string,
  isActive: boolean,
): Promise<Warehouse> {
  return request<Warehouse>(`/warehouses/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  });
}

export function createMovement(request: ApiRequest, input: MovementInput): Promise<Movement> {
  return request<Movement>("/inventory/movements", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function listStock(
  request: ApiRequest,
  params: { productId?: string; warehouseId?: string } = {},
): Promise<StockRow[]> {
  return request<StockRow[]>(`/inventory/stock?${buildQuery(params)}`);
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") {
      search.set(key, String(value));
    }
  }
  return search.toString();
}

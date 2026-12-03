import type { ApiRequest } from "../api/client";
import { buildQuery } from "../catalog/api";
import type { Paginated } from "../catalog/types";
import type { Customer, CustomerInput } from "./types";

type ListCustomersParams = {
  page?: number;
  pageSize?: number;
  search?: string;
  isActive?: boolean;
};

export function listCustomers(
  request: ApiRequest,
  params: ListCustomersParams = {},
): Promise<Paginated<Customer>> {
  return request<Paginated<Customer>>(`/customers?${buildQuery(params)}`);
}

export function createCustomer(request: ApiRequest, input: CustomerInput): Promise<Customer> {
  return request<Customer>("/customers", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateCustomer(
  request: ApiRequest,
  id: string,
  input: CustomerInput,
): Promise<Customer> {
  return request<Customer>(`/customers/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function updateCustomerStatus(
  request: ApiRequest,
  id: string,
  isActive: boolean,
): Promise<Customer> {
  return request<Customer>(`/customers/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  });
}

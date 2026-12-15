import type { ApiRequest } from "../api/client";
import type { CreateUserInput, PaginatedUsers, UpdateUserInput, User } from "./types";

export function listUsers(
  request: ApiRequest,
  params: { page?: number; pageSize?: number } = {},
): Promise<PaginatedUsers> {
  const search = new URLSearchParams();
  search.set("page", String(params.page ?? 1));
  search.set("pageSize", String(params.pageSize ?? 20));
  return request<PaginatedUsers>(`/users?${search.toString()}`);
}

export function createUser(request: ApiRequest, input: CreateUserInput): Promise<User> {
  return request<User>("/users", { method: "POST", body: JSON.stringify(input) });
}

export function updateUser(
  request: ApiRequest,
  id: string,
  input: UpdateUserInput,
): Promise<User> {
  return request<User>(`/users/${id}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function updateUserStatus(
  request: ApiRequest,
  id: string,
  isActive: boolean,
): Promise<User> {
  return request<User>(`/users/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  });
}

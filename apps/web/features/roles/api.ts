import type { ApiRequest } from "../api/client";
import type { CreateRoleInput, Permission, Role, UpdateRoleInput } from "./types";

export function listRoles(request: ApiRequest): Promise<Role[]> {
  return request<Role[]>("/roles");
}

export function createRole(request: ApiRequest, input: CreateRoleInput): Promise<Role> {
  return request<Role>("/roles", { method: "POST", body: JSON.stringify(input) });
}

export function updateRole(
  request: ApiRequest,
  id: string,
  input: UpdateRoleInput,
): Promise<Role> {
  return request<Role>(`/roles/${id}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function setRolePermissions(
  request: ApiRequest,
  id: string,
  permissionCodes: string[],
): Promise<Role> {
  return request<Role>(`/roles/${id}/permissions`, {
    method: "PUT",
    body: JSON.stringify({ permissionCodes }),
  });
}

export function listPermissions(request: ApiRequest): Promise<Permission[]> {
  return request<Permission[]>("/permissions");
}

export function assignRole(
  request: ApiRequest,
  roleId: string,
  userId: string,
): Promise<void> {
  return request<undefined>(`/roles/${roleId}/users/${userId}`, { method: "POST" });
}

export function removeRole(
  request: ApiRequest,
  roleId: string,
  userId: string,
): Promise<void> {
  return request<undefined>(`/roles/${roleId}/users/${userId}`, { method: "DELETE" });
}

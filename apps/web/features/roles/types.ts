import type { ApiSchema } from "@saint333/api-client";

/** Contrato de roles generado desde OpenAPI. */
export type Role = ApiSchema["RoleResponseDto"];
export type CreateRoleInput = ApiSchema["CreateRoleDto"];
export type UpdateRoleInput = ApiSchema["UpdateRoleDto"];
export type Permission = ApiSchema["PermissionResponseDto"];

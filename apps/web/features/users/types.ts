import type { ApiSchema } from "@saint333/api-client";

/** Contrato de usuarios generado desde OpenAPI. */
export type User = ApiSchema["UserResponseDto"];
export type PaginatedUsers = ApiSchema["PaginatedUsersDto"];
export type CreateUserInput = ApiSchema["CreateUserDto"];
export type UpdateUserInput = ApiSchema["UpdateUserDto"];

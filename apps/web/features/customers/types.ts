import type { ApiSchema } from "@saint333/api-client";

/** Contrato de clientes generado desde OpenAPI. */
export type Customer = ApiSchema["CustomerResponseDto"];
export type CustomerInput = ApiSchema["CreateCustomerDto"];

import type { ApiSchema } from "@saint333/api-client";

/** Contrato de ventas generado desde OpenAPI. */
export type SaleStatus = ApiSchema["SaleResponseDto"]["status"];
export type SaleParty = ApiSchema["SaleCustomerDto"];
export type SaleLine = ApiSchema["SaleLineResponseDto"];
export type Sale = ApiSchema["SaleResponseDto"];
export type SaleLineInput = ApiSchema["SaleLineDto"];
export type SaleInput = ApiSchema["CreateSaleDto"];
export type SaleUpdateInput = Omit<SaleInput, "number">;

import type { ApiSchema } from "@saint333/api-client";

/** Contrato de compras generado desde OpenAPI. */
export type PurchaseStatus = ApiSchema["PurchaseResponseDto"]["status"];
export type PurchaseParty = ApiSchema["PurchasePartyDto"];
export type PurchaseLine = ApiSchema["PurchaseLineResponseDto"];
export type Purchase = ApiSchema["PurchaseResponseDto"];
export type PurchaseLineInput = ApiSchema["PurchaseLineDto"];
export type PurchaseInput = ApiSchema["CreatePurchaseDto"];
export type PurchaseUpdateInput = Omit<PurchaseInput, "number">;

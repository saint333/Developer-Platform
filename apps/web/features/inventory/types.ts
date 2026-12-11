import type { ApiSchema } from "@saint333/api-client";

import type { ProductCategory } from "../catalog/types";

export type { Paginated } from "../catalog/types";

/** Contrato OpenAPI del almacén. */
export type Warehouse = ApiSchema["WarehouseResponseDto"];

export type WarehouseInput = {
  code?: string;
  name: string;
};

export type MovementType = "IN" | "OUT" | "ADJUSTMENT";

export type Movement = ApiSchema["MovementResponseDto"];

export type MovementInput = {
  productId: string;
  warehouseId: string;
  type: MovementType;
  quantity: number;
  reason?: string | null;
  idempotencyKey: string;
};

export type StockRow = {
  productId: string;
  warehouseId: string;
  quantity: number;
};

export type ProductOption = {
  id: string;
  sku: string;
  name: string;
  category: ProductCategory | null;
};

import type { ProductCategory } from "../catalog/types";

export type { Paginated } from "../catalog/types";

export type Warehouse = {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type WarehouseInput = {
  code?: string;
  name: string;
};

export type MovementType = "IN" | "OUT" | "ADJUSTMENT";

export type Movement = {
  id: string;
  productId: string;
  warehouseId: string;
  type: MovementType;
  quantity: number;
  reason: string | null;
  actorId: string | null;
  createdAt: string;
};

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

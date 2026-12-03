export type PurchaseStatus = "DRAFT" | "RECEIVED" | "CANCELLED";

export type PurchaseParty = {
  id: string;
  code: string;
  name: string;
};

export type PurchaseLine = {
  id: string;
  productId: string;
  sku: string;
  name: string;
  quantity: number;
  unitCost: string;
  lineTotal: string;
};

export type Purchase = {
  id: string;
  number: string;
  status: PurchaseStatus;
  supplier: PurchaseParty;
  warehouse: PurchaseParty;
  notes: string | null;
  lines: PurchaseLine[];
  total: string;
  receivedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PurchaseLineInput = {
  productId: string;
  quantity: number;
  unitCost: number;
};

export type PurchaseInput = {
  number: string;
  supplierId: string;
  warehouseId: string;
  notes: string | null;
  lines: PurchaseLineInput[];
};

export type PurchaseUpdateInput = Omit<PurchaseInput, "number">;

export type SaleStatus = "DRAFT" | "CONFIRMED" | "CANCELLED";

export type SaleParty = {
  id: string;
  code: string;
  name: string;
};

export type SaleLine = {
  id: string;
  productId: string;
  sku: string;
  name: string;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
};

export type Sale = {
  id: string;
  number: string;
  status: SaleStatus;
  customer: SaleParty | null;
  warehouse: SaleParty;
  notes: string | null;
  lines: SaleLine[];
  total: string;
  confirmedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SaleLineInput = {
  productId: string;
  quantity: number;
  unitPrice: number;
};

export type SaleInput = {
  number: string;
  customerId: string | null;
  warehouseId: string;
  notes: string | null;
  lines: SaleLineInput[];
};

export type SaleUpdateInput = Omit<SaleInput, "number">;

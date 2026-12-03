export type Variant = {
  id: string;
  productId: string;
  sku: string;
  name: string;
  price: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type VariantInput = {
  productId: string;
  sku: string;
  name: string;
  price: number | null;
};

export type VariantUpdateInput = {
  sku?: string;
  name?: string;
  price?: number | null;
};

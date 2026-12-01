export type Category = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
  productCount: number;
  createdAt: string;
  updatedAt: string;
};

export type ProductCategory = {
  id: string;
  name: string;
  slug: string;
};

export type Product = {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  price: string;
  cost: string | null;
  isActive: boolean;
  category: ProductCategory | null;
  createdAt: string;
  updatedAt: string;
};

export type Paginated<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
};

export type CategoryInput = {
  name: string;
  slug?: string;
  description?: string | null;
};

export type ProductInput = {
  sku: string;
  name: string;
  description?: string | null;
  price: number;
  cost?: number | null;
  categoryId?: string | null;
};

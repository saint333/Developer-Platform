export type ReportOverview = {
  period: {
    from: string;
    to: string;
  };
  sales: {
    count: number;
    units: number;
    revenue: string;
  };
  purchases: {
    count: number;
    units: number;
    cost: string;
  };
  stock: {
    totalUnits: number;
    productCount: number;
    warehouseCount: number;
  };
};

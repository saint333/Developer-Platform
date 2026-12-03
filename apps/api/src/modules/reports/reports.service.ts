import { Injectable } from "@nestjs/common";
import { InventoryService } from "../inventory";
import { PurchasesService } from "../purchases";
import { SalesService } from "../sales";

export interface ReportOverview {
  period: { from: Date; to: Date };
  sales: { count: number; units: number; revenue: string };
  purchases: { count: number; units: number; cost: string };
  stock: { totalUnits: number; productCount: number; warehouseCount: number };
}

const DEFAULT_PERIOD_DAYS = 30;

/**
 * Reportes: solo lectura, compuesta con los servicios públicos de cada módulo (ADR 025).
 * No escribe tablas ajenas ni mantiene agregados propios.
 */
@Injectable()
export class ReportsService {
  constructor(
    private readonly sales: SalesService,
    private readonly purchases: PurchasesService,
    private readonly inventory: InventoryService,
  ) {}

  async overview(query: { from?: Date; to?: Date }): Promise<ReportOverview> {
    const to = query.to ?? new Date();
    const from =
      query.from ?? new Date(to.getTime() - DEFAULT_PERIOD_DAYS * 24 * 60 * 60 * 1000);
    const [sales, purchases, stock] = await Promise.all([
      this.sales.summary(from, to),
      this.purchases.summary(from, to),
      this.inventory.summary(),
    ]);
    return {
      period: { from, to },
      sales: { count: sales.count, units: sales.units, revenue: sales.revenue.toFixed(2) },
      purchases: {
        count: purchases.count,
        units: purchases.units,
        cost: purchases.cost.toFixed(2),
      },
      stock,
    };
  }
}

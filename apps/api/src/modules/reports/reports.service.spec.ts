import { Prisma } from "../../infrastructure/prisma/generated/client";
import type { InventoryService } from "../inventory";
import type { PurchasesService } from "../purchases";
import type { SalesService } from "../sales";
import { reportQuerySchema } from "./dto/report-query.dto";
import { ReportsService } from "./reports.service";

const ORG = "org-1";

describe("ReportsService", () => {
  function build() {
    const sales = {
      summary: jest.fn().mockResolvedValue({
        count: 2,
        units: 5,
        revenue: new Prisma.Decimal("99.5"),
      }),
    };
    const purchases = {
      summary: jest.fn().mockResolvedValue({
        count: 1,
        units: 10,
        cost: new Prisma.Decimal("80"),
      }),
    };
    const inventory = {
      summary: jest.fn().mockResolvedValue({
        totalUnits: 15,
        productCount: 3,
        warehouseCount: 2,
      }),
    };
    const service = new ReportsService(
      sales as unknown as SalesService,
      purchases as unknown as PurchasesService,
      inventory as unknown as InventoryService,
    );
    return { service, sales, purchases, inventory };
  }

  it("compone el resumen con los importes formateados", async () => {
    const { service, sales, purchases, inventory } = build();
    const from = new Date("2026-11-01T00:00:00.000Z");
    const to = new Date("2026-11-30T23:59:59.999Z");
    const overview = await service.overview(ORG, { from, to });
    expect(sales.summary).toHaveBeenCalledWith(ORG, from, to);
    expect(purchases.summary).toHaveBeenCalledWith(ORG, from, to);
    expect(inventory.summary).toHaveBeenCalledWith(ORG);
    expect(overview).toEqual({
      period: { from, to },
      sales: { count: 2, units: 5, revenue: "99.50" },
      purchases: { count: 1, units: 10, cost: "80.00" },
      stock: { totalUnits: 15, productCount: 3, warehouseCount: 2 },
    });
  });

  it("usa los últimos 30 días cuando no se indica periodo", async () => {
    const { service, sales } = build();
    const to = new Date("2026-12-02T12:00:00.000Z");
    jest.useFakeTimers().setSystemTime(to);
    try {
      const overview = await service.overview(ORG, {});
      expect(overview.period.to).toEqual(to);
      expect(overview.period.from).toEqual(new Date("2026-11-02T12:00:00.000Z"));
      expect(sales.summary).toHaveBeenCalledWith(ORG, overview.period.from, to);
    } finally {
      jest.useRealTimers();
    }
  });

  it("valida el periodo y normaliza fechas sin hora", () => {
    expect(reportQuerySchema.safeParse({ from: "2026-11-30", to: "2026-11-01" }).success).toBe(
      false,
    );
    expect(reportQuerySchema.safeParse({ from: "no-es-fecha" }).success).toBe(false);
    const parsed = reportQuerySchema.parse({ from: "2026-11-01", to: "2026-11-01" });
    expect(parsed.from?.toISOString()).toBe("2026-11-01T00:00:00.000Z");
    expect(parsed.to?.toISOString()).toBe("2026-11-01T23:59:59.999Z");
  });
});

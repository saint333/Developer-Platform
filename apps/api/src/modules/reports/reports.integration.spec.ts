import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../../infrastructure/prisma/generated/client";
import type { PrismaService } from "../../infrastructure/prisma/prisma.module";
import type { AuditService } from "../audit/audit.service";
import type { CategoriesService } from "../categories";
import { CustomersService } from "../customers/customers.service";
import { InventoryService } from "../inventory/inventory.service";
import { ProductsService } from "../products/products.service";
import { PurchasesService } from "../purchases/purchases.service";
import { SalesService } from "../sales/sales.service";
import { SuppliersService } from "../suppliers/suppliers.service";
import { WarehousesService } from "../warehouses/warehouses.service";
import { DEFAULT_ORGANIZATION_ID } from "../organizations/organization-context.service";
import { ReportsService } from "./reports.service";

/**
 * Integración real contra PostgreSQL. Requiere TEST_DATABASE_URL apuntando a una base
 * de pruebas dedicada (nunca la de desarrollo). Sin esa variable, la suite se omite.
 */
const testUrl = process.env["TEST_DATABASE_URL"];
const describeIfDb = testUrl ? describe : describe.skip;

describeIfDb("ReportsService (integración con PostgreSQL)", () => {
  let prisma: PrismaClient;
  let reports: ReportsService;
  let supplierId: string;
  let warehouseId: string;
  let productId: string;
  let saleId: string;
  let purchaseId: string;
  let inventory: InventoryService;
  let baselineStock: { totalUnits: number };
  const actorId = "00000000-0000-4000-8000-00000000a007";
  const ORG = DEFAULT_ORGANIZATION_ID;
  const tag = `RP-${String(Date.now())}`;

  beforeAll(async () => {
    prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: testUrl ?? "" }) });
    const audit = { record: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const db = prisma as unknown as PrismaService;
    const products = new ProductsService(db, audit, {
      ensureExists: jest.fn().mockResolvedValue(undefined),
    } as unknown as CategoriesService);
    const warehouses = new WarehousesService(db, audit);
    const customers = new CustomersService(db, audit);
    const suppliers = new SuppliersService(db, audit);
    inventory = new InventoryService(db, audit, products, warehouses);
    const sales = new SalesService(db, audit, customers, warehouses, products, inventory);
    const purchases = new PurchasesService(db, audit, suppliers, warehouses, products, inventory);
    reports = new ReportsService(sales, purchases, inventory);

    baselineStock = await inventory.summary(ORG);

    const supplier = await prisma.supplier.create({
      data: { organizationId: ORG, code: `${tag}-SUP`, name: "Proveedor de reportes" },
    });
    supplierId = supplier.id;
    const warehouse = await prisma.warehouse.create({
      data: { organizationId: ORG, code: `${tag}-WH`, name: "Almacén de reportes" },
    });
    warehouseId = warehouse.id;
    const product = await prisma.product.create({
      data: { organizationId: ORG, sku: `${tag}-SKU`, name: "Producto de reportes", price: "25.00" },
    });
    productId = product.id;

    const purchase = await purchases.create(ORG, 
      {
        number: `${tag}-CMP`,
        supplierId,
        warehouseId,
        lines: [{ productId, quantity: 10, unitCost: 12 }],
      },
      actorId,
    );
    purchaseId = purchase.id;
    await purchases.receive(ORG, purchaseId, actorId);

    const sale = await sales.create(ORG, 
      {
        number: `${tag}-VTA`,
        warehouseId,
        lines: [{ productId, quantity: 2, unitPrice: 25 }],
      },
      actorId,
    );
    saleId = sale.id;
    await sales.confirm(ORG, saleId, actorId);
  });

  afterAll(async () => {
    await prisma.inventoryMovement.deleteMany({
      where: {
        OR: [
          { idempotencyKey: { startsWith: `sale:${saleId}:` } },
          { idempotencyKey: { startsWith: `purchase:${purchaseId}:` } },
        ],
      },
    });
    await prisma.sale.deleteMany({ where: { id: saleId } });
    await prisma.purchase.deleteMany({ where: { id: purchaseId } });
    await prisma.supplier.deleteMany({ where: { id: supplierId } });
    await prisma.product.deleteMany({ where: { id: productId } });
    await prisma.warehouse.deleteMany({ where: { id: warehouseId } });
    await prisma.$disconnect();
  });

  // Otras suites de integración comparten la base de pruebas y pueden dejar documentos del
  // periodo abiertos; se comprueba que el resumen incluye lo creado aquí, no un total exacto.
  it("resume ventas, compras y stock del periodo", async () => {
    const from = new Date(Date.now() - 60 * 60 * 1000);
    const to = new Date(Date.now() + 60 * 60 * 1000);
    const overview = await reports.overview(ORG, { from, to });

    expect(overview.period).toEqual({ from, to });
    expect(overview.sales.count).toBeGreaterThanOrEqual(1);
    expect(overview.sales.units).toBeGreaterThanOrEqual(2);
    expect(Number(overview.sales.revenue)).toBeGreaterThanOrEqual(50);
    expect(overview.purchases.count).toBeGreaterThanOrEqual(1);
    expect(overview.purchases.units).toBeGreaterThanOrEqual(10);
    expect(Number(overview.purchases.cost)).toBeGreaterThanOrEqual(120);
    // El stock es global: se compara con la línea base tomada antes de las operaciones de esta suite.
    expect(overview.stock.totalUnits - baselineStock.totalUnits).toBe(8);
    expect(overview.stock.productCount).toBeGreaterThanOrEqual(1);
    expect(overview.stock.warehouseCount).toBeGreaterThanOrEqual(1);
  });
});

import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../../infrastructure/prisma/generated/client";
import type { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { AuditService } from "../audit/audit.service";
import { CategoriesService } from "../categories/categories.service";
import { CustomersService } from "../customers/customers.service";
import { FilesService } from "../files/files.service";
import type { FileStorage } from "../files/infrastructure/file-storage";
import { InventoryService } from "../inventory/inventory.service";
import { NotificationsService } from "../notifications/notifications.service";
import { ProductsService } from "../products/products.service";
import { PurchasesService } from "../purchases/purchases.service";
import { ReportsService } from "../reports/reports.service";
import { SalesService } from "../sales/sales.service";
import { SuppliersService } from "../suppliers/suppliers.service";
import { PasswordService } from "../../common/security/password.service";
import { UsersService } from "../users/users.service";
import { VariantsService } from "../variants/variants.service";
import { WarehousesService } from "../warehouses/warehouses.service";
import { DEFAULT_ORGANIZATION_ID, OrganizationContextService } from "./organization-context.service";
import { OrganizationsService } from "./organizations.service";

/**
 * Pruebas de aislamiento multiempresa (ADR 026) contra PostgreSQL real.
 * Requiere TEST_DATABASE_URL apuntando a una base de pruebas dedicada; sin esa variable se omiten.
 * La organización A (predeterminada) no debe leer, modificar, relacionar ni reportar datos de B.
 */
const testUrl = process.env["TEST_DATABASE_URL"];
const describeIfDb = testUrl ? describe : describe.skip;

const ORG_A = DEFAULT_ORGANIZATION_ID;
const ORG_B = "00000000-0000-4000-8000-0000000000b2";
const USER_A = "00000000-0000-4000-8000-00000000c001";
const USER_B = "00000000-0000-4000-8000-00000000c002";
const ACTOR_A = "00000000-0000-4000-8000-00000000a001";
const USER_ONLY_B = "00000000-0000-4000-8000-00000000c003";

describeIfDb("Aislamiento multiempresa (integración con PostgreSQL)", () => {
  let prisma: PrismaClient;
  let context: OrganizationContextService;
  let categories: CategoriesService;
  let products: ProductsService;
  let customers: CustomersService;
  let suppliers: SuppliersService;
  let warehouses: WarehousesService;
  let inventory: InventoryService;
  let purchases: PurchasesService;
  let sales: SalesService;
  let reports: ReportsService;
  let variants: VariantsService;
  let files: FilesService;
  let notifications: NotificationsService;
  let auditService: AuditService;
  let organizations: OrganizationsService;

  const tag = `iso-${String(Date.now())}`;
  const originalMode = process.env["TENANCY_MODE"];
  let warehouseB: string;
  let categoryB: string;
  let productB: string;
  let customerB: string;
  let supplierB: string;
  let saleB: string;
  let purchaseB: string;
  let variantB: string;
  let fileB: string;
  let notificationB: string;

  beforeAll(async () => {
    prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: testUrl ?? "" }) });
    const db = prisma as unknown as PrismaService;
    const audit = new AuditService(db);

    await prisma.organization.upsert({
      where: { id: ORG_B },
      update: {},
      create: { id: ORG_B, name: "Organización B", slug: `iso-b-${tag}` },
    });
    await prisma.user.upsert({
      where: { id: USER_B },
      update: {},
      create: { id: USER_B, email: `iso-b-${tag}@test.local`, passwordHash: "x", name: "Usuario B" },
    });
    await prisma.organizationMember.upsert({
      where: { organizationId_userId: { organizationId: ORG_B, userId: USER_B } },
      update: {},
      create: { organizationId: ORG_B, userId: USER_B, status: "ACTIVE" },
    });

    auditService = audit;
    context = new OrganizationContextService(db);
    organizations = new OrganizationsService(db, audit);
    categories = new CategoriesService(db, audit);
    products = new ProductsService(db, audit, categories);
    variants = new VariantsService(db, audit, products);
    notifications = new NotificationsService(db);
    // Almacenamiento de prueba: las pruebas de aislamiento fallan antes de tocar el disco.
    const storage: FileStorage = {
      save: () => Promise.resolve(),
      read: () => Promise.resolve(Buffer.from("")),
      delete: () => Promise.resolve(),
    };
    files = new FilesService(db, audit, storage);
    customers = new CustomersService(db, audit);
    suppliers = new SuppliersService(db, audit);
    warehouses = new WarehousesService(db, audit);
    inventory = new InventoryService(db, audit, products, warehouses);
    sales = new SalesService(db, audit, customers, warehouses, products, inventory);
    purchases = new PurchasesService(db, audit, suppliers, warehouses, products, inventory);
    reports = new ReportsService(sales, purchases, inventory);

    // Datos de la organización B, creados con sus propios servicios (ORG_B como contexto).
    const wb = await prisma.warehouse.create({
      data: { organizationId: ORG_B, code: `${tag}-WB`, name: "Almacén B" },
    });
    warehouseB = wb.id;
    const catB = await prisma.category.create({
      data: { organizationId: ORG_B, name: "Categoría B", slug: `${tag}-cat-b` },
    });
    categoryB = catB.id;
    const pb = await prisma.product.create({
      data: { organizationId: ORG_B, sku: `${tag}-PB`, name: "Producto B", price: 30 },
    });
    productB = pb.id;
    const cb = await prisma.customer.create({
      data: { organizationId: ORG_B, code: `${tag}-CB`, name: "Cliente B" },
    });
    customerB = cb.id;
    const sb = await prisma.supplier.create({
      data: { organizationId: ORG_B, code: `${tag}-SB`, name: "Proveedor B" },
    });
    supplierB = sb.id;
    // Un miembro que solo pertenece a B, para comprobar el aislamiento de membresías.
    await prisma.user.upsert({
      where: { id: USER_ONLY_B },
      update: {},
      create: {
        id: USER_ONLY_B,
        email: `iso-only-b-${tag}@test.local`,
        passwordHash: "x",
        name: "Usuario solo de B",
      },
    });
    await prisma.organizationMember.upsert({
      where: { organizationId_userId: { organizationId: ORG_B, userId: USER_ONLY_B } },
      update: {},
      create: { organizationId: ORG_B, userId: USER_ONLY_B, status: "ACTIVE" },
    });
    const variant = await prisma.productVariant.create({
      data: { organizationId: ORG_B, productId: productB, sku: `${tag}-VB1`, name: "Variante B" },
    });
    variantB = variant.id;
    const file = await prisma.storedFile.create({
      data: {
        organizationId: ORG_B,
        ownerId: USER_B,
        originalName: "nota-b.txt",
        mimeType: "text/plain",
        sizeBytes: 3,
        storageKey: `${tag}-file-b`,
      },
    });
    fileB = file.id;
    const notification = await notifications.create(USER_B, { title: "Aviso B", body: "Solo B" });
    notificationB = notification.id;
    await inventory.createMovement(
      ORG_B,
      { productId: productB, warehouseId: warehouseB, type: "IN", quantity: 5, idempotencyKey: `${tag}-in-b` },
      USER_B,
    );
    const sale = await sales.create(
      ORG_B,
      {
        number: `${tag}-VB`,
        warehouseId: warehouseB,
        customerId: customerB,
        lines: [{ productId: productB, quantity: 1, unitPrice: 30 }],
      },
      USER_B,
    );
    saleB = sale.id;
    await sales.confirm(ORG_B, saleB, USER_B);
    const purchase = await purchases.create(
      ORG_B,
      {
        number: `${tag}-CB`,
        supplierId: supplierB,
        warehouseId: warehouseB,
        lines: [{ productId: productB, quantity: 2, unitCost: 10 }],
      },
      USER_B,
    );
    purchaseB = purchase.id;
    await purchases.receive(ORG_B, purchaseB, USER_B);
  });

  afterAll(async () => {
    if (originalMode === undefined) delete process.env["TENANCY_MODE"];
    else process.env["TENANCY_MODE"] = originalMode;
    await prisma.inventoryMovement.deleteMany({ where: { organizationId: ORG_B } });
    await prisma.saleLine.deleteMany({ where: { organizationId: ORG_B } });
    await prisma.sale.deleteMany({ where: { organizationId: ORG_B } });
    await prisma.purchaseLine.deleteMany({ where: { organizationId: ORG_B } });
    await prisma.purchase.deleteMany({ where: { organizationId: ORG_B } });
    await prisma.category.deleteMany({ where: { organizationId: ORG_B } });
    await prisma.customer.deleteMany({ where: { organizationId: ORG_B } });
    await prisma.supplier.deleteMany({ where: { organizationId: ORG_B } });
    await prisma.product.deleteMany({ where: { organizationId: ORG_B } });
    await prisma.warehouse.deleteMany({ where: { organizationId: ORG_B } });
    await prisma.productVariant.deleteMany({ where: { organizationId: ORG_B } });
    await prisma.storedFile.deleteMany({ where: { organizationId: ORG_B } });
    await prisma.notification.deleteMany({ where: { userId: USER_B } });
    await prisma.auditLog.deleteMany({ where: { organizationId: ORG_B } });
    await prisma.organizationMember.deleteMany({ where: { organizationId: ORG_B } });
    await prisma.user.deleteMany({ where: { id: { in: [USER_B, USER_ONLY_B] } } });
    await prisma.organization.deleteMany({ where: { id: ORG_B } });
    await prisma.$disconnect();
  });

  describe("OrganizationContext (ADR 026)", () => {
    it("en single usa la organización predeterminada sin cabecera", async () => {
      process.env["TENANCY_MODE"] = "single";
      await prisma.user.upsert({
        where: { id: USER_A },
        update: {},
        create: { id: USER_A, email: `iso-a-${tag}@test.local`, passwordHash: "x", name: "Usuario A" },
      });
      await prisma.organizationMember.upsert({
        where: { organizationId_userId: { organizationId: ORG_A, userId: USER_A } },
        update: {},
        create: { organizationId: ORG_A, userId: USER_A, status: "ACTIVE" },
      });
      const access = await context.resolve(USER_A, undefined);
      expect(access.organizationId).toBe(ORG_A);
    });

    it("en multi exige una cabecera X-Organization-Id válida", async () => {
      process.env["TENANCY_MODE"] = "multi";
      await expect(context.resolve(USER_A, undefined)).rejects.toBeInstanceOf(BadRequestException);
      await expect(context.resolve(USER_A, "no-es-uuid")).rejects.toBeInstanceOf(BadRequestException);
    });

    it("en multi rechaza una organización donde el usuario no es miembro ACTIVE", async () => {
      process.env["TENANCY_MODE"] = "multi";
      await expect(context.resolve(USER_A, ORG_B)).rejects.toBeInstanceOf(ForbiddenException);
      await expect(context.resolve(USER_B, ORG_A)).rejects.toBeInstanceOf(ForbiddenException);
    });

    it("en multi acepta una organización con membresía ACTIVE", async () => {
      process.env["TENANCY_MODE"] = "multi";
      const access = await context.resolve(USER_B, ORG_B);
      expect(access.organizationId).toBe(ORG_B);
    });
  });

  describe("Lectura y modificación de datos ajenos", () => {
    it("un producto de B no se lee desde A", async () => {
      await expect(products.getById(ORG_A, productB)).rejects.toBeInstanceOf(NotFoundException);
    });

    it("un producto de B no se modifica ni se desactiva desde A", async () => {
      await expect(products.update(ORG_A, productB, { name: "hack" }, ACTOR_A)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      await expect(
        products.updateStatus(ORG_A, productB, { isActive: false }, ACTOR_A),
      ).rejects.toBeInstanceOf(NotFoundException);
      const stillActive = await prisma.product.findUniqueOrThrow({ where: { id: productB } });
      expect(stillActive.name).toBe("Producto B");
      expect(stillActive.isActive).toBe(true);
    });

    it("una categoría y un almacén de B no se leen ni se modifican desde A", async () => {
      await expect(categories.getById(ORG_A, categoryB)).rejects.toBeInstanceOf(NotFoundException);
      await expect(
        categories.update(ORG_A, categoryB, { name: "hack" }, ACTOR_A),
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(warehouses.getById(ORG_A, warehouseB)).rejects.toBeInstanceOf(NotFoundException);
      await expect(
        warehouses.update(ORG_A, warehouseB, { name: "hack" }, ACTOR_A),
      ).rejects.toBeInstanceOf(NotFoundException);
      const [category, warehouse] = await Promise.all([
        prisma.category.findUniqueOrThrow({ where: { id: categoryB } }),
        prisma.warehouse.findUniqueOrThrow({ where: { id: warehouseB } }),
      ]);
      expect(category.name).toBe("Categoría B");
      expect(warehouse.name).toBe("Almacén B");
    });

    it("un cliente y un proveedor de B no se leen desde A", async () => {
      await expect(customers.getById(ORG_A, customerB)).rejects.toBeInstanceOf(NotFoundException);
      await expect(suppliers.getById(ORG_A, supplierB)).rejects.toBeInstanceOf(NotFoundException);
    });

    it("una venta de B no se lee ni se confirma desde A", async () => {
      await expect(sales.getById(ORG_A, saleB)).rejects.toBeInstanceOf(NotFoundException);
      await expect(sales.confirm(ORG_A, saleB, ACTOR_A)).rejects.toBeInstanceOf(NotFoundException);
      const sale = await prisma.sale.findUniqueOrThrow({ where: { id: saleB } });
      expect(sale.status).toBe("CONFIRMED");
    });

    it("una compra de B no se lee ni se recibe desde A", async () => {
      await expect(purchases.getById(ORG_A, purchaseB)).rejects.toBeInstanceOf(NotFoundException);
      await expect(purchases.receive(ORG_A, purchaseB, ACTOR_A)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe("Almacenes, relaciones y stock ajenos", () => {
    it("no se registra un movimiento en un almacén de B desde A", async () => {
      await expect(
        inventory.createMovement(
          ORG_A,
          { productId: productB, warehouseId: warehouseB, type: "IN", quantity: 1, idempotencyKey: `${tag}-x1` },
          ACTOR_A,
        ),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it("no se crea una venta en A con almacén o cliente de B", async () => {
      const localWarehouse = await prisma.warehouse.create({
        data: { organizationId: ORG_A, code: `${tag}-WA`, name: "Almacén A" },
      });
      const localProduct = await prisma.product.create({
        data: { organizationId: ORG_A, sku: `${tag}-PA`, name: "Producto A", price: 5 },
      });
      try {
        await expect(
          sales.create(
            ORG_A,
            {
              warehouseId: warehouseB,
              lines: [{ productId: localProduct.id, quantity: 1, unitPrice: 5 }],
            } as never,
            ACTOR_A,
          ),
        ).rejects.toBeInstanceOf(NotFoundException);
        await expect(
          sales.create(
            ORG_A,
            {
              warehouseId: localWarehouse.id,
              customerId: customerB,
              lines: [{ productId: localProduct.id, quantity: 1, unitPrice: 5 }],
            } as never,
            ACTOR_A,
          ),
        ).rejects.toBeInstanceOf(NotFoundException);
      } finally {
        await prisma.sale.deleteMany({ where: { organizationId: ORG_A, warehouseId: localWarehouse.id } });
        await prisma.product.deleteMany({ where: { id: localProduct.id } });
        await prisma.warehouse.deleteMany({ where: { id: localWarehouse.id } });
      }
    });

    it("no se crea una compra en A con proveedor de B", async () => {
      const localWarehouse = await prisma.warehouse.create({
        data: { organizationId: ORG_A, code: `${tag}-WA2`, name: "Almacén A2" },
      });
      const localProduct = await prisma.product.create({
        data: { organizationId: ORG_A, sku: `${tag}-PA2`, name: "Producto A2", price: 5 },
      });
      try {
        await expect(
          purchases.create(
            ORG_A,
            {
              supplierId: supplierB,
              warehouseId: localWarehouse.id,
              lines: [{ productId: localProduct.id, quantity: 1, unitCost: 1 }],
            } as never,
            ACTOR_A,
          ),
        ).rejects.toBeInstanceOf(NotFoundException);
      } finally {
        await prisma.product.deleteMany({ where: { id: localProduct.id } });
        await prisma.warehouse.deleteMany({ where: { id: localWarehouse.id } });
      }
    });

    it("el stock de B no aparece en el resumen de A", async () => {
      const summaryA = await inventory.summary(ORG_A);
      const summaryB = await inventory.summary(ORG_B);
      expect(summaryB.totalUnits).toBeGreaterThan(0);
      expect(summaryA.totalUnits).toBe(
        (await prisma.inventoryMovement.aggregate({
          where: { organizationId: ORG_A },
          _sum: { quantity: true },
        }))._sum.quantity ?? 0,
      );
      const stock = await inventory.getStock(ORG_A, { warehouseId: warehouseB });
      expect(stock).toEqual([]);
    });
  });

  describe("Reportes", () => {
    it("el resumen de A no incluye las ventas ni compras de B", async () => {
      const from = new Date(Date.now() - 60 * 60 * 1000);
      const to = new Date(Date.now() + 60 * 60 * 1000);
      const overviewA = await reports.overview(ORG_A, { from, to });
      const overviewB = await reports.overview(ORG_B, { from, to });
      expect(overviewB.sales.count).toBeGreaterThanOrEqual(1);
      expect(overviewB.purchases.count).toBeGreaterThanOrEqual(1);
      expect(overviewA.sales.count).toBe(
        await prisma.sale.count({
          where: { organizationId: ORG_A, status: "CONFIRMED", confirmedAt: { gte: from, lte: to } },
        }),
      );
      expect(overviewA.sales.count).not.toBe(overviewB.sales.count);
    });
  });

  describe("Usuarios compartidos entre organizaciones", () => {
    it("un administrador de A no puede cambiar el estado ni la contraseña de un usuario de B", async () => {
      // USER_B es miembro de A y de B: el caso que el parche debe bloquear.
      await prisma.organizationMember.upsert({
        where: { organizationId_userId: { organizationId: ORG_A, userId: USER_B } },
        update: { status: "ACTIVE" },
        create: { organizationId: ORG_A, userId: USER_B, status: "ACTIVE" },
      });
      const users = new UsersService(
        prisma as unknown as PrismaService,
        new PasswordService(),
        new AuditService(prisma as unknown as PrismaService),
      );
      await expect(users.updateStatus(ORG_A, USER_B, { isActive: false }, ACTOR_A)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      await expect(
        users.update(ORG_A, USER_B, { password: "NuevaClave-123456" }, ACTOR_A),
      ).rejects.toBeInstanceOf(ForbiddenException);
      const unchanged = await prisma.user.findUniqueOrThrow({ where: { id: USER_B } });
      expect(unchanged.isActive).toBe(true);
    });
  });

  describe("Variantes, archivos, notificaciones, auditoría y miembros", () => {
    it("una variante de B no se lee, no se lista ni se modifica desde A", async () => {
      await expect(variants.getById(ORG_A, variantB)).rejects.toBeInstanceOf(NotFoundException);
      await expect(
        variants.update(ORG_A, variantB, { name: "hack" }, ACTOR_A),
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(
        variants.updateStatus(ORG_A, variantB, { isActive: false }, ACTOR_A),
      ).rejects.toBeInstanceOf(NotFoundException);
      const list = await variants.list(ORG_A, { productId: productB, page: 1, pageSize: 10 });
      expect(list.total).toBe(0);
      const unchanged = await prisma.productVariant.findUniqueOrThrow({ where: { id: variantB } });
      expect(unchanged.name).toBe("Variante B");
      expect(unchanged.isActive).toBe(true);
    });

    it("un archivo de B no se lista, no se lee ni se borra desde A", async () => {
      const readerA = { id: USER_A, organizationId: ORG_A, permissions: ["files.read"] };
      const adminA = { ...readerA, permissions: ["files.read", "files.delete"] };
      await expect(files.getForUser(readerA, fileB)).rejects.toBeInstanceOf(NotFoundException);
      await expect(files.downloadForUser(readerA, fileB)).rejects.toBeInstanceOf(NotFoundException);
      await expect(files.deleteForUser(adminA, fileB)).rejects.toBeInstanceOf(NotFoundException);
      const list = await files.listForUser(adminA, { page: 1, pageSize: 20 });
      expect(list.items.some((item) => item.id === fileB)).toBe(false);
      const stillThere = await prisma.storedFile.findUniqueOrThrow({ where: { id: fileB } });
      expect(stillThere.organizationId).toBe(ORG_B);
    });

    it("una notificación de otra persona no se lista ni se marca como leída", async () => {
      const list = await notifications.listForUser(USER_A, { skip: 0, take: 20 });
      expect(list.some((item) => item.id === notificationB)).toBe(false);
      await expect(notifications.markRead(USER_A, notificationB)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      const unchanged = await prisma.notification.findUniqueOrThrow({ where: { id: notificationB } });
      expect(unchanged.readAt).toBeNull();
    });

    it("la auditoría de A no incluye eventos de B", async () => {
      const listA = await auditService.list({ organizationId: ORG_A, skip: 0, take: 50 });
      const listB = await auditService.list({ organizationId: ORG_B, skip: 0, take: 50 });
      expect(listB.total).toBeGreaterThan(0);
      expect(listA.items.filter((item) => item.organizationId === ORG_B)).toEqual([]);
    });

    it("una membresía de B no se lista, no se suspende ni se retira desde A", async () => {
      const membersA = await organizations.listMembers(ORG_A);
      expect(membersA.some((member) => member.user.id === USER_ONLY_B)).toBe(false);
      await expect(
        organizations.updateMemberStatus(ORG_A, USER_ONLY_B, { status: "SUSPENDED" }, ACTOR_A),
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(organizations.removeMember(ORG_A, USER_ONLY_B, ACTOR_A)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      const unchanged = await prisma.organizationMember.findUniqueOrThrow({
        where: { organizationId_userId: { organizationId: ORG_B, userId: USER_ONLY_B } },
      });
      expect(unchanged.status).toBe("ACTIVE");
    });
  });
});

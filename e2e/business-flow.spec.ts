import { expect, test, type APIRequestContext } from "@playwright/test";

/**
 * AUD-015: recorrido empresarial completo contra una aplicación generada y dos organizaciones.
 * Ejercita API real + PostgreSQL: productos, compras, recepción, ventas, inventario, reportes
 * y aislamiento entre organizaciones. Se ejecuta con:
 *   E2E_API_URL=http://localhost:4000 E2E_ADMIN_PASSWORD=... pnpm exec playwright test e2e/business-flow.spec.ts
 */
const apiUrl = process.env["E2E_API_URL"] ?? "http://localhost:4000";
const email = process.env["E2E_ADMIN_EMAIL"] ?? "admin@example.com";
const password = process.env["E2E_ADMIN_PASSWORD"];
const webOrigin = process.env["E2E_WEB_ORIGIN"] ?? "http://localhost:3000";

test.skip(!password, "Define E2E_ADMIN_PASSWORD para ejecutar el flujo empresarial.");

type Session = { token: string; organizationId: string };

async function login(request: APIRequestContext, userEmail: string, userPassword: string): Promise<string> {
  const response = await request.post(`${apiUrl}/auth/login`, {
    data: { email: userEmail, password: userPassword },
    headers: { Origin: webOrigin },
  });
  expect(response.status(), await response.text()).toBe(200);
  const body = (await response.json()) as { accessToken: string };
  return body.accessToken;
}

function headers(token: string, organizationId: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    "X-Organization-Id": organizationId,
    Origin: webOrigin,
  };
}

async function post<T>(request: APIRequestContext, session: Session, path: string, data: unknown): Promise<T> {
  const response = await request.post(`${apiUrl}${path}`, { data, headers: headers(session.token, session.organizationId) });
  expect(response.status(), `${path}: ${await response.text()}`).toBeLessThan(300);
  return (await response.json()) as T;
}

async function get<T>(request: APIRequestContext, session: Session, path: string): Promise<T> {
  const response = await request.get(`${apiUrl}${path}`, { headers: headers(session.token, session.organizationId) });
  expect(response.status(), `${path}: ${await response.text()}`).toBe(200);
  return (await response.json()) as T;
}

test("compra, venta, inventario, reportes y aislamiento entre dos organizaciones", async ({ request }) => {
  const suffix = Date.now().toString(36);
  const token = await login(request, email, String(password));
  const memberships = await get<{ items: { id: string; slug: string }[] }>(
    request,
    { token, organizationId: "" },
    "/organizations/me",
  );
  const main = memberships.items.find((item) => item.slug === "default")?.id ?? memberships.items[0]?.id;
  expect(main, "El administrador debe pertenecer a una organización").toBeTruthy();
  const platform: Session = { token, organizationId: String(main) };
  // Organización nueva por ejecución: los totales del reporte no dependen de datos previos.
  const createdA = await post<{ id: string }>(request, platform, "/organizations", {
    name: `Tienda ${suffix}`,
  });
  const orgA: Session = { token, organizationId: createdA.id };
  const orgB = await post<{ id: string }>(request, orgA, "/organizations", { name: `Sucursal ${suffix}` });

  const warehouse = await post<{ id: string }>(request, orgA, "/warehouses", { name: `Almacén ${suffix}`, code: `W-${suffix}` });
  const supplier = await post<{ id: string }>(request, orgA, "/suppliers", {
    code: `SUP-${suffix}`,
    name: `Proveedor ${suffix}`,
  });
  const customer = await post<{ id: string }>(request, orgA, "/customers", {
    code: `CUS-${suffix}`,
    name: `Cliente ${suffix}`,
  });
  const category = await post<{ id: string }>(request, orgA, "/categories", { name: `Categoría ${suffix}` });
  const product = await post<{ id: string }>(request, orgA, "/products", {
    sku: `E2E-${suffix}`,
    name: `Producto ${suffix}`,
    price: 15,
    categoryId: category.id,
  });

  const purchase = await post<{ id: string }>(request, orgA, "/purchases", {
    number: `PC-${suffix}`,
    supplierId: supplier.id,
    warehouseId: warehouse.id,
    lines: [{ productId: product.id, quantity: 10, unitCost: 8 }],
  });
  await post(request, orgA, `/purchases/${purchase.id}/receive`, {});

  let stock = await get<{ productId: string; quantity: number }[]>(request, orgA, `/inventory/stock?productId=${product.id}`);
  expect(stock.find((row) => row.productId === product.id)?.quantity).toBe(10);
  let movements = await get<{ total: number; items: { type: string; quantity: number }[] }>(
    request,
    orgA,
    `/inventory/movements?productId=${product.id}`,
  );
  expect(movements.total).toBe(1);
  expect(movements.items[0]).toMatchObject({ type: "IN", quantity: 10 });

  const sale = await post<{ id: string }>(request, orgA, "/sales", {
    number: `SV-${suffix}`,
    customerId: customer.id,
    warehouseId: warehouse.id,
    lines: [{ productId: product.id, quantity: 4, unitPrice: 15 }],
  });
  await post(request, orgA, `/sales/${sale.id}/confirm`, {});

  stock = await get<{ productId: string; quantity: number }[]>(request, orgA, `/inventory/stock?productId=${product.id}`);
  expect(stock.find((row) => row.productId === product.id)?.quantity).toBe(6);
  movements = await get(request, orgA, `/inventory/movements?productId=${product.id}`);
  expect(movements.total).toBe(2);

  const overview = await get<{ sales: { count: number; units: number; revenue: string } }>(
    request,
    orgA,
    "/reports/overview",
  );
  expect(overview.sales).toMatchObject({ count: 1, units: 4, revenue: "60.00" });

  const warehouseB = await post<{ id: string }>(request, { token, organizationId: orgB.id }, "/warehouses", {
    name: `Almacén B ${suffix}`,
    code: `WB-${suffix}`,
  });
  const orgBSession: Session = { token, organizationId: orgB.id };
  const productsB = await get<{ total: number }>(request, orgBSession, "/products");
  expect(productsB.total).toBe(0);
  const stockB = await get<unknown[]>(request, orgBSession, `/inventory/stock?warehouseId=${warehouseB.id}`);
  expect(stockB).toHaveLength(0);
  const crossOrg = await request.get(`${apiUrl}/products/${product.id}`, {
    headers: headers(token, orgB.id),
  });
  expect(crossOrg.status()).toBe(404);
  const reportsB = await get<{ stock: { totalUnits: number } }>(request, orgBSession, "/reports/overview");
  expect(reportsB.stock.totalUnits).toBe(0);

  const memberEmail = `miembro-${suffix}@example.com`;
  await post(request, orgA, "/users", { email: memberEmail, name: `Miembro ${suffix}`, password: "Miembro1234" });
  await post(request, orgBSession, "/organizations/current/members", { email: memberEmail });
  const memberToken = await login(request, memberEmail, "Miembro1234");
  const memberInB = await request.get(`${apiUrl}/auth/session`, {
    headers: headers(memberToken, orgB.id),
  });
  expect(memberInB.status()).toBe(200);
  const memberInA = await request.get(`${apiUrl}/products`, { headers: headers(memberToken, orgA.organizationId) });
  expect(memberInA.status()).toBe(403);
});

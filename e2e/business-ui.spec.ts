import { expect, test, type Page } from "@playwright/test";

/**
 * AUD-015 (UI): recorrido empresarial completo por las pantallas reales contra una aplicación
 * generada y PostgreSQL real. Requiere el stack arrancado:
 *   E2E_BASE_URL=http://localhost:3000 E2E_API_URL=http://localhost:4000 E2E_ADMIN_PASSWORD=...
 *   pnpm exec playwright test e2e/business-ui.spec.ts
 */
const email = process.env["E2E_ADMIN_EMAIL"] ?? "admin@example.com";
const password = process.env["E2E_ADMIN_PASSWORD"];
const apiUrl = process.env["E2E_API_URL"] ?? "http://localhost:4000";
const webOrigin = process.env["E2E_WEB_ORIGIN"] ?? "http://localhost:3000";

test.skip(!password, "Define E2E_ADMIN_PASSWORD para ejecutar el recorrido por la interfaz.");
test.setTimeout(180_000);

async function signIn(page: Page): Promise<void> {
  await page.goto("/catalog/categories");
  // Esperar a la hidratación antes de rellenar: si el formulario se rellena mientras React
  // todavía no ha montado los handlers, la hidratación restablece los valores vacíos.
  await page.waitForLoadState("networkidle");
  if (await page.getByRole("heading", { name: "Iniciar sesión" }).isVisible().catch(() => false)) {
    await page.getByLabel("Correo").fill(email);
    await page.getByLabel("Contraseña").fill(String(password));
    await page.getByRole("button", { name: "Entrar" }).click();
  }
  await expect(page.getByRole("button", { name: "Salir" })).toBeVisible({ timeout: 30_000 });
}

async function choose(page: Page, label: string, option: string): Promise<void> {
  await page.getByLabel(label, { exact: true }).click();
  await page.getByRole("option", { name: option }).first().click();
}

test("compra, venta, inventario, reportes y aislamiento desde el navegador", async ({ page, request }) => {
  const suffix = Date.now().toString(36);
  const category = `Categoría UI ${suffix}`;
  const warehouse = `Almacén UI ${suffix}`;
  const warehouseCode = `WUI-${suffix}`;
  const product = `Producto UI ${suffix}`;
  const sku = `UI-${suffix}`;
  const supplier = `Proveedor UI ${suffix}`;
  const customer = `Cliente UI ${suffix}`;

  const login = await request.post(`${apiUrl}/auth/login`, {
    data: { email, password: String(password) },
    headers: { Origin: webOrigin },
  });
  expect(login.status()).toBe(200);
  const { accessToken } = (await login.json()) as { accessToken: string };
  const memberships = await request.get(`${apiUrl}/organizations/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const orgs = (await memberships.json()) as { items: { id: string; name: string }[] };
  const platform = orgs.items[0];
  expect(platform).toBeTruthy();
  // Organización nueva por ejecución: stock y reporte no dependen de datos previos.
  const createdOrgA = await request.post(`${apiUrl}/organizations`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "X-Organization-Id": platform.id,
      Origin: webOrigin,
    },
    data: { name: `Tienda UI ${suffix}` },
  });
  expect(createdOrgA.status(), await createdOrgA.text()).toBeLessThan(300);
  const orgA = (await createdOrgA.json()) as { id: string; name: string };
  const createdOrg = await request.post(`${apiUrl}/organizations`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "X-Organization-Id": orgA.id,
      Origin: webOrigin,
    },
    data: { name: `Sucursal UI ${suffix}` },
  });
  expect(createdOrg.status(), await createdOrg.text()).toBeLessThan(300);
  const orgB = (await createdOrg.json()) as { id: string; name: string };

  await signIn(page);
  await choose(page, "Organización", orgA.name);
  await expect(page.locator("#category-name")).toBeVisible();

  // Categoría
  await page.locator("#category-name").fill(category);
  await page.getByRole("button", { name: "Crear categoría" }).click();
  await expect(page.getByText(category, { exact: true }).first()).toBeVisible();

  // Almacén
  await page.goto("/inventory/warehouses");
  await page.locator("#warehouse-code").fill(warehouseCode);
  await page.locator("#warehouse-name").fill(warehouse);
  await page.getByRole("button", { name: "Crear almacén" }).click();
  await expect(page.getByText(warehouse, { exact: true }).first()).toBeVisible();

  // Producto
  await page.goto("/catalog/products");
  await page.locator("#product-sku").fill(sku);
  await page.locator("#product-name").fill(product);
  await page.locator("#product-price").fill("15");
  await page.locator("#product-cost").fill("8");
  await page.locator("#product-category").click();
  await page.getByRole("option", { name: category }).first().click();
  await page.getByRole("button", { name: "Crear producto" }).click();
  await expect(page.getByText(product, { exact: true }).first()).toBeVisible();

  // Proveedor y cliente
  await page.goto("/suppliers");
  await page.locator("#supplier-code").fill(`SUI-${suffix}`);
  await page.locator("#supplier-name").fill(supplier);
  await page.getByRole("button", { name: "Crear proveedor" }).click();
  await expect(page.getByText(supplier, { exact: true }).first()).toBeVisible();

  await page.goto("/customers");
  await page.locator("#customer-code").fill(`CUI-${suffix}`);
  await page.locator("#customer-name").fill(customer);
  await page.getByRole("button", { name: "Crear cliente" }).click();
  await expect(page.getByText(customer, { exact: true }).first()).toBeVisible();

  // Compra y recepción
  await page.goto("/purchases");
  const purchaseNumber = `PCUI-${suffix}`.toUpperCase();
  await page.locator("#purchase-number").fill(purchaseNumber);
  await choose(page, "Proveedor", supplier);
  await choose(page, "Almacén", warehouse);
  await choose(page, "Producto de la línea 1", product);
  await page.getByLabel("Cantidad de la línea 1").fill("10");
  await page.getByLabel("Coste de la línea 1").fill("8");
  await page.getByRole("button", { name: "Crear borrador" }).click();
  await expect(page.getByText(purchaseNumber, { exact: true })).toBeVisible();
  const purchaseRow = page.getByRole("row").filter({ hasText: purchaseNumber });
  await purchaseRow.getByRole("button", { name: "Recibir", exact: true }).click();
  await expect(purchaseRow.getByText("Recibida", { exact: true })).toBeVisible();

  // Venta y confirmación
  await page.goto("/sales");
  const saleNumber = `SVUI-${suffix}`.toUpperCase();
  await page.locator("#sale-number").fill(saleNumber);
  await choose(page, "Cliente", customer);
  await choose(page, "Almacén", warehouse);
  await choose(page, "Producto de la línea 1", product);
  await page.getByLabel("Cantidad de la línea 1").fill("4");
  await page.getByLabel("Precio de la línea 1").fill("15");
  await page.getByRole("button", { name: "Crear borrador" }).click();
  await expect(page.getByText(saleNumber, { exact: true })).toBeVisible();
  const saleRow = page.getByRole("row").filter({ hasText: saleNumber });
  await saleRow.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect(saleRow.getByText("Confirmada", { exact: true })).toBeVisible();

  // Reportes: 6 unidades y 60 EUR tras recibir 10 y vender 4
  await page.goto("/reports");
  await expect(page.getByText("Stock actual")).toBeVisible();
  await expect(page.getByText("6 uds", { exact: true })).toBeVisible();
  await expect(page.getByText("60,00 €", { exact: true })).toBeVisible();

  // Organización B: sin productos, stock ni ventas de A
  await choose(page, "Organización", orgB.name);
  await page.goto("/catalog/products");
  await expect(page.getByText(product, { exact: true })).toHaveCount(0);
  await page.goto("/reports");
  await expect(page.getByText("0 uds", { exact: true })).toBeVisible();

  // Acceso directo/API con el contexto de B al producto de A: 404
  const cross = await request.get(`${apiUrl}/products`, {
    headers: { Authorization: `Bearer ${accessToken}`, "X-Organization-Id": orgB.id },
  });
  expect(cross.status()).toBe(200);
  const listB = (await cross.json()) as { total: number };
  expect(listB.total).toBe(0);
});

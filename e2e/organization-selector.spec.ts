import { expect, test, type Page } from "@playwright/test";

/**
 * Selector de organización en modo `multi` (ADR 026 y 027).
 * Requiere los datos de `pnpm --filter @saint333/api run db:seed:e2e`: una segunda organización
 * «Sucursal Norte» con un almacén distinto al de la organización predeterminada.
 */

const email = process.env["E2E_ADMIN_EMAIL"] ?? process.env["SEED_ADMIN_EMAIL"] ?? "admin@example.com";
const password = process.env["E2E_ADMIN_PASSWORD"] ?? process.env["SEED_ADMIN_PASSWORD"];

test.skip(!password, "Define E2E_ADMIN_PASSWORD (o SEED_ADMIN_PASSWORD) para ejecutar el E2E.");

const DEFAULT_ORGANIZATION = "Organización predeterminada";
const OTHER_ORGANIZATION = "Sucursal Norte";
const FOREIGN_ORGANIZATION_ID = "00000000-0000-4000-8000-0000000000ff";

async function signIn(page: Page): Promise<void> {
  await page.goto("/inventory/warehouses");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(String(password));
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("button", { name: "Salir" })).toBeVisible();
}

test("un usuario con dos organizaciones ve el selector y ambas opciones", async ({ page }) => {
  await signIn(page);

  const selector = page.getByLabel("Organización");
  await expect(selector).toBeVisible();
  await expect(selector).toContainText(DEFAULT_ORGANIZATION);

  await selector.click();
  await expect(page.getByRole("option", { name: OTHER_ORGANIZATION })).toBeVisible();
  await expect(page.getByRole("option", { name: DEFAULT_ORGANIZATION })).toBeVisible();
});

test("cambiar de organización actualiza los datos, persiste y no deja datos de la anterior", async ({
  page,
}) => {
  await signIn(page);
  await expect(page.getByText("Almacén Centro")).toBeVisible();

  await page.getByLabel("Organización").click();
  await page.getByRole("option", { name: OTHER_ORGANIZATION }).click();

  await expect(page.getByText("Almacén Norte")).toBeVisible();
  await expect(page.getByText("Almacén Centro")).toHaveCount(0);

  // La selección sobrevive a una recarga dentro de la misma pestaña.
  await page.reload();
  await expect(page.getByLabel("Organización")).toContainText(OTHER_ORGANIZATION);
  await expect(page.getByText("Almacén Norte")).toBeVisible();
  await expect(page.getByText("Almacén Centro")).toHaveCount(0);
});

test("una organización ajena no se puede seleccionar manipulando sessionStorage", async ({ page }) => {
  await signIn(page);

  await page.evaluate(
    (organizationId) => window.sessionStorage.setItem("active-organization-id", organizationId),
    FOREIGN_ORGANIZATION_ID,
  );
  await page.reload();

  // Vuelve a una organización válida del usuario y no muestra datos ajenos.
  await expect(page.getByLabel("Organización")).toContainText(DEFAULT_ORGANIZATION);
  await expect(page.getByText("Almacén Centro")).toBeVisible();
  await expect(page.getByText("Almacén Norte")).toHaveCount(0);
});

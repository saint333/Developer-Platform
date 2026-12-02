import { expect, test } from "@playwright/test";

const email = process.env["E2E_ADMIN_EMAIL"] ?? process.env["SEED_ADMIN_EMAIL"] ?? "admin@example.com";
const password = process.env["E2E_ADMIN_PASSWORD"] ?? process.env["SEED_ADMIN_PASSWORD"];

test.skip(!password, "Define E2E_ADMIN_PASSWORD (o SEED_ADMIN_PASSWORD) para ejecutar el E2E.");

test("la navegación protegida exige sesión y el cierre la revoca", async ({ page }) => {
  await page.goto("/inventory/warehouses");
  await expect(page.getByRole("heading", { name: "Iniciar sesión" })).toBeVisible();

  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(String(password));
  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(page.getByRole("button", { name: "Salir" })).toBeVisible();

  // La sesión sobrevive a una recarga gracias a la cookie HttpOnly de refresh.
  await page.reload();
  await expect(page.getByRole("button", { name: "Salir" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Iniciar sesión" })).toHaveCount(0);

  await page.getByRole("button", { name: "Salir" }).click();
  await expect(page.getByRole("heading", { name: "Iniciar sesión" })).toBeVisible();
});

test("las credenciales inválidas no abren sesión", async ({ page }) => {
  await page.goto("/inventory/warehouses");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(`${String(password)}-incorrecta`);
  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(page.getByRole("heading", { name: "Iniciar sesión" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Salir" })).toHaveCount(0);
});

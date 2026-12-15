import { expect, test } from "@playwright/test";

const email = process.env["E2E_ADMIN_EMAIL"] ?? process.env["SEED_ADMIN_EMAIL"] ?? "admin@example.com";

test("el acceso ofrece recuperar la contraseña", async ({ page }) => {
  await page.goto("/inventory/warehouses");
  await page.getByRole("link", { name: "¿Olvidaste tu contraseña?" }).click();

  await expect(page.getByRole("heading", { name: "Recuperar contraseña" })).toBeVisible();
  await expect(page.getByLabel("Correo")).toBeVisible();
});

test("la solicitud responde igual con una cuenta existente o desconocida", async ({ page }) => {
  for (const address of [email, "no-existe-en-la-plataforma@example.com"]) {
    await page.goto("/forgot-password");
    await page.getByLabel("Correo").fill(address);
    await page.getByRole("button", { name: "Enviar enlace" }).click();

    // Respuesta neutra: la UI nunca revela si el correo existe.
    await expect(
      page.getByText("Si existe una cuenta con ese correo, enviamos un enlace de recuperación"),
    ).toBeVisible();
  }
});

test("sin token la pantalla avisa y no deja guardar", async ({ page }) => {
  await page.goto("/reset-password");

  await expect(page.getByRole("heading", { name: "Nueva contraseña" })).toBeVisible();
  await expect(page.getByText("Falta el enlace de recuperación")).toBeVisible();
  await expect(page.getByRole("button", { name: "Guardar contraseña" })).toBeDisabled();
});

test("las contraseñas distintas no se envían", async ({ page }) => {
  await page.goto("/reset-password?token=token-de-prueba-con-longitud-suficiente");

  await page.getByLabel("Contraseña", { exact: true }).fill("Clave12345");
  await page.getByLabel("Repite la contraseña").fill("OtraClave12345");
  await page.getByRole("button", { name: "Guardar contraseña" }).click();

  await expect(page.getByText("Las contraseñas no coinciden")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Nueva contraseña" })).toBeVisible();
});

test("un token no válido muestra el error del servidor", async ({ page }) => {
  await page.goto("/reset-password?token=token-invalido-de-prueba-xxxxxxxx");

  await page.getByLabel("Contraseña", { exact: true }).fill("Clave12345");
  await page.getByLabel("Repite la contraseña").fill("Clave12345");
  await page.getByRole("button", { name: "Guardar contraseña" }).click();

  await expect(page.getByText("El enlace no es válido o ha caducado")).toBeVisible();
});

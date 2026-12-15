import { expect, test, type APIRequestContext } from "@playwright/test";

/**
 * Gestión de usuarios y control de permisos contra la API real (AGENTS §12).
 *
 * No hay pantalla de usuarios todavía, así que el recorrido se hace con la API administrativa:
 * alta de usuario, rol limitado, comprobación de que solo accede a lo permitido y bloqueo al
 * desactivarlo. El usuario creado queda desactivado al final; su email lleva marca de tiempo para
 * no chocar con ejecuciones anteriores.
 */

const email =
  process.env["E2E_ADMIN_EMAIL"] ?? process.env["SEED_ADMIN_EMAIL"] ?? "admin@example.com";
const password = process.env["E2E_ADMIN_PASSWORD"] ?? process.env["SEED_ADMIN_PASSWORD"];
const apiUrl = process.env["E2E_API_URL"] ?? "http://localhost:4000";

test.skip(
  !password,
  "Define E2E_ADMIN_PASSWORD (o SEED_ADMIN_PASSWORD) para ejecutar el E2E de usuarios y permisos.",
);

/** Inicia sesión y devuelve el token de acceso, o `null` si las credenciales no valen. */
async function signIn(
  request: APIRequestContext,
  userEmail: string,
  userPassword: string,
): Promise<string | null> {
  const response = await request.post(`${apiUrl}/auth/login`, {
    data: { email: userEmail, password: userPassword },
  });
  if (response.status() !== 200) {
    return null;
  }
  const body = (await response.json()) as { accessToken: string };
  return body.accessToken;
}

test("un usuario nuevo solo accede a lo que su rol permite y no entra si está desactivado", async ({
  request,
}) => {
  const suffix = String(Date.now());
  const newEmail = `e2e-permisos-${suffix}@example.com`;
  const newPassword = "E2ePassword123";
  const roleName = `E2E_LECTOR_${suffix}`;

  const adminToken = await signIn(request, email, String(password));
  expect(adminToken, "el administrador inicia sesión").not.toBeNull();

  const memberships = await request.get(`${apiUrl}/organizations/me`, {
    headers: { Authorization: `Bearer ${String(adminToken)}` },
  });
  expect(memberships.status()).toBe(200);
  const { items } = (await memberships.json()) as { items: { id: string }[] };
  expect(items.length, "el administrador pertenece a una organización").toBeGreaterThan(0);

  const organizationId = items[0]?.id ?? "";
  const adminHeaders = {
    Authorization: `Bearer ${String(adminToken)}`,
    "X-Organization-Id": organizationId,
  };

  // Alta: el usuario nace miembro de la organización del administrador.
  const createdUser = await request.post(`${apiUrl}/users`, {
    headers: adminHeaders,
    data: { email: newEmail, name: "E2E Permisos", password: newPassword },
  });
  expect(createdUser.status(), "el administrador crea el usuario").toBe(201);
  const { id: userId } = (await createdUser.json()) as { id: string };

  // Rol propio con un único permiso: leer usuarios.
  const createdRole = await request.post(`${apiUrl}/roles`, {
    headers: adminHeaders,
    data: { name: roleName, description: "Rol mínimo del E2E", permissionCodes: ["users.read"] },
  });
  expect(createdRole.status(), "el administrador crea el rol").toBe(201);
  const { id: roleId } = (await createdRole.json()) as { id: string };

  const assigned = await request.post(`${apiUrl}/roles/${roleId}/users/${userId}`, {
    headers: adminHeaders,
  });
  expect(assigned.status(), "el rol queda asignado").toBe(204);

  // El usuario limitado entra y solo usa lo que su rol permite.
  const token = await signIn(request, newEmail, newPassword);
  expect(token, "el usuario nuevo inicia sesión").not.toBeNull();
  const headers = {
    Authorization: `Bearer ${String(token)}`,
    "X-Organization-Id": organizationId,
  };

  const allowed = await request.get(`${apiUrl}/users`, { headers });
  expect(allowed.status(), "users.read permite listar usuarios").toBe(200);

  const forbiddenList = await request.get(`${apiUrl}/roles`, { headers });
  expect(forbiddenList.status(), "sin roles.read no se ven los roles").toBe(403);

  const forbiddenCreate = await request.post(`${apiUrl}/users`, {
    headers,
    data: { email: `e2e-prohibido-${suffix}@example.com`, name: "No", password: newPassword },
  });
  expect(forbiddenCreate.status(), "sin users.create no se crean usuarios").toBe(403);

  // Desactivarlo le impide volver a entrar.
  const deactivated = await request.patch(`${apiUrl}/users/${userId}/status`, {
    headers: adminHeaders,
    data: { isActive: false },
  });
  expect(deactivated.status(), "el administrador desactiva el usuario").toBe(200);

  expect(await signIn(request, newEmail, newPassword), "un usuario inactivo no entra").toBeNull();
});

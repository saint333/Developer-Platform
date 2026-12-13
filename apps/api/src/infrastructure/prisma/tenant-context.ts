import { AsyncLocalStorage } from "node:async_hooks";
import type { Prisma } from "./generated/client";

/**
 * Contexto de organización que se propaga a PostgreSQL dentro de una unidad de trabajo (ADR 046).
 * Los valores llegan siempre del contexto ya validado por el backend (sesión + membresía),
 * nunca de un parámetro HTTP sin comprobar.
 */
export interface TenantContext {
  userId: string | null;
  organizationId: string | null;
}

/** Contexto activo más el cliente transaccional que debe usarse en todas las consultas. */
export interface TenantScope extends TenantContext {
  client: Prisma.TransactionClient;
}

/**
 * Modelos protegidos por políticas RLS (`FORCE ROW LEVEL SECURITY`). Consultarlos fuera de una
 * unidad de trabajo falla en lugar de devolver cero filas: el error es visible en desarrollo.
 */
export const TENANT_SCOPED_MODELS: ReadonlySet<string> = new Set([
  "auditLog",
  "category",
  "customer",
  "inventoryMovement",
  "notification",
  "organizationMember",
  "product",
  "productVariant",
  "purchase",
  "purchaseLine",
  "role",
  "rolePermission",
  "sale",
  "saleLine",
  "storedFile",
  "supplier",
  "userRole",
  "warehouse",
]);

/** Error de programación: se intentó consultar una tabla con RLS sin contexto de organización. */
export class MissingTenantContextError extends Error {
  constructor(model: string) {
    super(
      `Acceso a "${model}" fuera de una unidad de trabajo con contexto (RLS). ` +
        "Envuelve la operación en TenantUnitOfWork.run() o usa un servicio que ya lo haga.",
    );
    this.name = "MissingTenantContextError";
  }
}

const storage = new AsyncLocalStorage<TenantScope>();

export function currentTenantScope(): TenantScope | undefined {
  return storage.getStore();
}

/** Contexto de la petición actual, aunque no haya transacción abierta. */
export function currentTenantContext(): TenantContext {
  const scope = storage.getStore();
  return { userId: scope?.userId ?? null, organizationId: scope?.organizationId ?? null };
}

export function runInTenantScope<T>(scope: TenantScope, fn: () => Promise<T>): Promise<T> {
  return storage.run(scope, fn);
}

/**
 * Fija el contexto para la transacción en curso. `set_config(..., true)` lo hace local a la
 * transacción: al terminar (commit o rollback) la conexión vuelve al pool sin contexto residual.
 * Los valores se envían como parámetros, nunca concatenados en el SQL.
 */
/**
 * Cambia la organización del contexto dentro de la transacción en curso, sin tocar el usuario.
 * Se usa en las operaciones de plataforma sobre otra organización (alta, cambio de estado): la
 * auditoría y las tablas con RLS deben quedar en la organización afectada, no en la del operador.
 */
export async function setTenantOrganization(
  client: Prisma.TransactionClient,
  organizationId: string,
): Promise<void> {
  await client.$queryRaw`SELECT set_config('app.organization_id', ${organizationId}, true)`;
}

export async function applyTenantContext(
  client: Prisma.TransactionClient,
  context: TenantContext,
): Promise<void> {
  await client.$queryRaw`
    SELECT set_config('app.user_id', ${context.userId ?? ""}, true),
           set_config('app.organization_id', ${context.organizationId ?? ""}, true)
  `;
}

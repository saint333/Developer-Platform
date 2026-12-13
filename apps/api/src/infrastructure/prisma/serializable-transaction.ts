import { ConflictException } from "@nestjs/common";
import { Prisma } from "./generated/client";
import type { PrismaService } from "./prisma.module";
import { currentTenantContext, currentTenantScope } from "./tenant-context";

/** Número máximo de intentos de una transacción Serializable que choca con otra (P2034). */
export const SERIALIZABLE_MAX_ATTEMPTS = 3;

/**
 * Ejecuta una transacción Serializable reintentando solo los fallos de serialización de
 * PostgreSQL (P2034), con un número fijo de intentos. Si se agotan, devuelve un 409 controlado
 * para que el cliente reintente. Cualquier otro error se propaga sin cambios.
 *
 * Solo debe usarse cuando la transacción la abre este servicio: una transacción recibida
 * desde fuera no puede reintentarse aquí.
 */
export async function runSerializable<T>(
  prisma: PrismaService,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      // Con unidad de trabajo activa la transacción es nueva (aislamiento propio) y hereda el
      // contexto de organización; el reintento se hace aquí, nunca dentro de la transacción.
      if (currentTenantScope()) {
        return await prisma.$transactionInContext(currentTenantContext(), fn, {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        });
      }
      return await prisma.$transaction(fn, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      if (!isSerializationFailure(error)) {
        throw error;
      }
      if (attempt >= SERIALIZABLE_MAX_ATTEMPTS) {
        throw new ConflictException("El saldo cambió por otra operación concurrente. Reintente la operación.");
      }
    }
  }
}

/**
 * Fallo de serialización de PostgreSQL (SQLSTATE 40001). Según el driver llega de dos formas:
 * - P2034 (`PrismaClientKnownRequestError`), con el cliente Prisma clásico.
 * - `DriverAdapterError` con `kind: "TransactionWriteConflict"`, con `@prisma/adapter-pg`,
 *   que no se traduce a P2034.
 */
export function isSerializationFailure(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code === "P2034";
  }
  return isTransactionWriteConflict(error);
}

function isTransactionWriteConflict(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const cause = (error as { cause?: unknown }).cause;
  const kind = typeof cause === "object" && cause !== null ? (cause as { kind?: unknown }).kind : undefined;
  return (error as { name?: unknown }).name === "DriverAdapterError" && kind === "TransactionWriteConflict";
}

import { Injectable } from "@nestjs/common";
import type { Prisma } from "./generated/client";
import { PrismaService } from "./prisma.service";
import { currentTenantContext, currentTenantScope, type TenantContext } from "./tenant-context";

/**
 * Unidad de trabajo contextual (ADR 046). Abre la transacción, fija el contexto de organización y
 * publica el cliente transaccional para que todos los servicios de la operación lo reutilicen.
 * Si ya hay una unidad abierta se reutiliza: nunca se anidan transacciones.
 */
@Injectable()
export class TenantUnitOfWork {
  constructor(private readonly prisma: PrismaService) {}

  /** Ejecuta `fn` con contexto (organización y/o usuario) o sin contexto si ambos son nulos. */
  async run<T>(context: TenantContext, fn: () => Promise<T>): Promise<T> {
    if (currentTenantScope()) {
      return fn();
    }
    return this.prisma.$transactionInContext(context, () => fn());
  }

  /** Igual que `run`, pero con aislamiento Serializable para operaciones de stock y dinero. */
  async runSerializable<T>(fn: () => Promise<T>): Promise<T> {
    if (currentTenantScope()) {
      return fn();
    }
    return this.prisma.$transactionInContext(currentTenantContext(), () => fn(), {
      isolationLevel: "Serializable" as Prisma.TransactionIsolationLevel,
    });
  }

  /** Contexto validado de la petición en curso (vacío fuera de una unidad de trabajo). */
  context(): TenantContext {
    return currentTenantContext();
  }
}

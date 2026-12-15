import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { loadEnv } from "../../config/env";
import { PrismaClient } from "./generated/client";
import type { Prisma } from "./generated/client";
import {
  MissingTenantContextError,
  TENANT_SCOPED_MODELS,
  applyTenantContext,
  currentTenantScope,
  runInTenantScope,
  type TenantContext,
} from "./tenant-context";

const TRANSACTION_TIMEOUT_MS = 15_000;
const TRANSACTION_MAX_WAIT_MS = 5_000;

interface TransactionOptions {
  isolationLevel?: Prisma.TransactionIsolationLevel;
  timeout?: number;
  maxWait?: number;
}

type BatchResult<P extends readonly Promise<unknown>[]> = {
  [K in keyof P]: P[K] extends Promise<infer R> ? R : never;
};

/**
 * Cliente Prisma único de la aplicación (ADR 046). Todos los modelos pasan por el contexto de la
 * petición: si hay una unidad de trabajo activa se usa su cliente transaccional (donde ya está
 * fijado `app.organization_id`), y si no la hay, las tablas con RLS rechazan la consulta.
 * Las tablas globales de identidad (usuarios, sesiones, organizaciones, permisos) no llevan RLS y
 * se pueden consultar sin contexto.
 */
@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  /** Cliente real. Solo para la propia unidad de trabajo y para scripts: nunca desde un servicio. */
  private readonly base: PrismaClient;

  constructor() {
    this.base = new PrismaClient({
      adapter: new PrismaPg({ connectionString: loadEnv().DATABASE_URL }),
    });
  }

  async onModuleInit(): Promise<void> {
    await this.base.$connect();
    await this.assertRlsIsEnforced();
  }

  /**
   * Comprueba que la conexión de la aplicación está sujeta a RLS (ADR 046). Con `REQUIRE_RLS`
   * (por defecto en producción) la aplicación no arranca si el rol es superusuario, tiene
   * `BYPASSRLS`, es propietario de una tabla con organización o si alguna tabla con
   * `organization_id` no tiene RLS + FORCE RLS + al menos una política. La comprobación recorre la
   * base, no una lista fija: un módulo nuevo sin políticas deja de pasar inadvertido.
   */
  private async assertRlsIsEnforced(): Promise<void> {
    const [row] = await this.base.$queryRaw<
      {
        role: string;
        isSuperuser: boolean;
        bypassesRls: boolean;
        scopedTables: number;
        unprotectedTables: string;
        ownedTables: number;
      }[]
    >`
      WITH scoped AS (
        SELECT c.oid, c.relname, c.relrowsecurity, c.relforcerowsecurity, c.relowner
          FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'public'
           AND c.relkind = 'r'
           AND EXISTS (
             SELECT 1 FROM pg_attribute a
              WHERE a.attrelid = c.oid AND a.attname = 'organization_id'
                AND a.attnum > 0 AND NOT a.attisdropped
           )
      )
      SELECT current_user AS "role",
             r.rolsuper AS "isSuperuser",
             r.rolbypassrls AS "bypassesRls",
             (SELECT count(*)::int FROM scoped) AS "scopedTables",
             (SELECT coalesce(string_agg(s.relname, ', ' ORDER BY s.relname), '')
                FROM scoped s
               WHERE NOT s.relrowsecurity
                  OR NOT s.relforcerowsecurity
                  OR NOT EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = s.oid)) AS "unprotectedTables",
             (SELECT count(*)::int FROM scoped s JOIN pg_roles o ON o.oid = s.relowner
               WHERE o.rolname = current_user) AS "ownedTables"
      FROM pg_roles r
      WHERE r.rolname = current_user
    `;
    if (!row) {
      return;
    }
    const problems: string[] = [];
    if (row.isSuperuser) problems.push("el rol es superusuario");
    if (row.bypassesRls) problems.push("el rol tiene BYPASSRLS");
    if (row.ownedTables > 0) problems.push("el rol es propietario de tablas con organización");
    if (row.unprotectedTables !== "") {
      problems.push(`sin RLS, FORCE RLS o políticas: ${row.unprotectedTables}`);
    }
    if (problems.length === 0) {
      return;
    }
    const message =
      `RLS no protege la conexión actual (rol "${row.role}"): ${problems.join("; ")}. ` +
      "Usa el rol de runtime en DATABASE_URL y aplica las migraciones con MIGRATE_DATABASE_URL (ADR 046).";
    if (loadEnv().REQUIRE_RLS) {
      throw new Error(message);
    }
    new Logger(PrismaService.name).warn(message);
  }

  async onModuleDestroy(): Promise<void> {
    await this.base.$disconnect();
  }

  /** Cliente sin enrutar. Uso interno de `TenantUnitOfWork` y de las pruebas. */
  get raw(): PrismaClient {
    return this.base;
  }

  private delegate<K extends keyof PrismaClient>(name: K): PrismaClient[K] {
    const scope = currentTenantScope();
    if (scope) {
      // El cliente transaccional expone los mismos delegados que el cliente base.
      const scoped = scope.client as unknown as PrismaClient;
      return scoped[name];
    }
    if (TENANT_SCOPED_MODELS.has(name as string)) {
      throw new MissingTenantContextError(name as string);
    }
    return this.base[name];
  }

  /**
   * Abre una transacción con el contexto indicado y ejecuta `fn` dentro de ella. Es el único punto
   * donde se fija `app.organization_id`; las consultas posteriores usan el cliente transaccional.
   */
  async $transactionInContext<R>(
    context: TenantContext,
    fn: (tx: Prisma.TransactionClient) => Promise<R>,
    options: TransactionOptions = {},
  ): Promise<R> {
    return this.base.$transaction(
      async (tx) => {
        await applyTenantContext(tx, context);
        return runInTenantScope({ ...context, client: tx }, () => fn(tx));
      },
      {
        ...(options.isolationLevel ? { isolationLevel: options.isolationLevel } : {}),
        timeout: options.timeout ?? TRANSACTION_TIMEOUT_MS,
        maxWait: options.maxWait ?? TRANSACTION_MAX_WAIT_MS,
      },
    );
  }

  /**
   * `$transaction` de Prisma con dos garantías: dentro de una unidad de trabajo reutiliza su
   * cliente (no hay transacciones anidadas) y, en el formulario de array, ejecuta en orden sobre
   * ese mismo cliente para conservar la atomicidad de la transacción exterior.
   */
  $transaction<P extends readonly Promise<unknown>[]>(
    arg: [...P],
    options?: TransactionOptions,
  ): Promise<BatchResult<P>>;
  $transaction<R>(
    arg: (tx: Prisma.TransactionClient) => Promise<R>,
    options?: TransactionOptions,
  ): Promise<R>;
  $transaction(arg: unknown, options?: TransactionOptions): Promise<unknown> {
    const scope = currentTenantScope();
    if (!scope) {
      return this.base.$transaction(arg as never, options);
    }
    if (Array.isArray(arg)) {
      return (async () => {
        const results: unknown[] = [];
        for (const item of arg) {
          results.push(await item);
        }
        return results;
      })();
    }
    const run = arg as (tx: Prisma.TransactionClient) => Promise<unknown>;
    // Ya hay transacción abierta: el callback se ejecuta sobre ella, sin abrir otra.
    return run(scope.client);
  }

  $queryRaw<T = unknown>(
    query: TemplateStringsArray,
    ...values: Prisma.Sql[]
  ): Prisma.PrismaPromise<T> {
    const client = currentTenantScope()?.client ?? this.base;
    return client.$queryRaw<T>(query, ...values);
  }

  $executeRaw(query: TemplateStringsArray, ...values: Prisma.Sql[]): Prisma.PrismaPromise<number> {
    const client = currentTenantScope()?.client ?? this.base;
    return client.$executeRaw(query, ...values);
  }

  // <modelos-de-la-composicion>
  // Cada `get` existe porque el tipo del delegado sale del cliente generado. El generador conserva
  // solo los modelos de la composición: un proyecto sin ventas no compila `saleLine`.
  get user(): PrismaClient["user"] {
    return this.delegate("user");
  }

  get permission(): PrismaClient["permission"] {
    return this.delegate("permission");
  }

  get organization(): PrismaClient["organization"] {
    return this.delegate("organization");
  }

  get session(): PrismaClient["session"] {
    return this.delegate("session");
  }

  /** Tokens de recuperación de contraseña: tabla global de identidad, sin políticas RLS. */
  get passwordResetToken(): PrismaClient["passwordResetToken"] {
    return this.delegate("passwordResetToken");
  }

  get organizationMember(): PrismaClient["organizationMember"] {
    return this.delegate("organizationMember");
  }

  get role(): PrismaClient["role"] {
    return this.delegate("role");
  }

  get rolePermission(): PrismaClient["rolePermission"] {
    return this.delegate("rolePermission");
  }

  get userRole(): PrismaClient["userRole"] {
    return this.delegate("userRole");
  }

  get auditLog(): PrismaClient["auditLog"] {
    return this.delegate("auditLog");
  }

  get notification(): PrismaClient["notification"] {
    return this.delegate("notification");
  }

  get category(): PrismaClient["category"] {
    return this.delegate("category");
  }

  get product(): PrismaClient["product"] {
    return this.delegate("product");
  }

  get productVariant(): PrismaClient["productVariant"] {
    return this.delegate("productVariant");
  }

  get warehouse(): PrismaClient["warehouse"] {
    return this.delegate("warehouse");
  }

  get inventoryMovement(): PrismaClient["inventoryMovement"] {
    return this.delegate("inventoryMovement");
  }

  get storedFile(): PrismaClient["storedFile"] {
    return this.delegate("storedFile");
  }

  get customer(): PrismaClient["customer"] {
    return this.delegate("customer");
  }

  get supplier(): PrismaClient["supplier"] {
    return this.delegate("supplier");
  }

  get purchase(): PrismaClient["purchase"] {
    return this.delegate("purchase");
  }

  get purchaseLine(): PrismaClient["purchaseLine"] {
    return this.delegate("purchaseLine");
  }

  get sale(): PrismaClient["sale"] {
    return this.delegate("sale");
  }

  get saleLine(): PrismaClient["saleLine"] {
    return this.delegate("saleLine");
  }
  // </modelos-de-la-composicion>
}

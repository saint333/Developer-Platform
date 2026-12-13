import { Module } from "@nestjs/common";
import { APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { LoggerModule } from "nestjs-pino";
import { AuthModule } from "./modules/auth";
import { HealthModule } from "./modules/health/health.module";
import { UsersModule } from "./modules/users";
import { AuditModule } from "./modules/audit";
import { FilesModule } from "./modules/files";
import { NotificationsModule } from "./modules/notifications";
import { RolesModule } from "./modules/roles";
import { PermissionsModule } from "./modules/permissions";
import { CategoriesModule } from "./modules/categories";
import { ProductsModule } from "./modules/products";
import { VariantsModule } from "./modules/variants";
import { CustomersModule } from "./modules/customers";
import { SuppliersModule } from "./modules/suppliers";
import { PurchasesModule } from "./modules/purchases";
import { SalesModule } from "./modules/sales";
import { randomUUID } from "node:crypto";
import { ReportsModule } from "./modules/reports";
import { WarehousesModule } from "./modules/warehouses";
import { InventoryModule } from "./modules/inventory";
import { PrismaModule } from "./infrastructure/prisma/prisma.module";
import { SecurityModule } from "./common/security/security.module";
import { TenantContextInterceptor } from "./common/interceptors/tenant-context.interceptor";

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        // El identificador viaja al log y a la respuesta para correlacionar incidencias (AUD-024).
        genReqId: (req) => {
          const assigned = (req as { id?: unknown }).id;
          if (typeof assigned === "string") {
            return assigned;
          }
          const header = req.headers["x-request-id"];
          return typeof header === "string" && /^[A-Za-z0-9._-]{1,128}$/.test(header)
            ? header
            : randomUUID();
        },
        // Nunca registrar credenciales, tokens ni cookies (AGENTS §6 y §10).
        redact: {
          paths: ["req.headers.authorization", "req.headers.cookie", "req.body.password"],
          censor: "[REDACTED]",
        },
      },
    }),
    // Solo se registra el límite general: el estricto de login se aplica en esa ruta con @Throttle.
    // Un throttler con nombre adicional se aplicaría a TODAS las rutas (lo haría el guard global).
    ThrottlerModule.forRoot([{ name: "default", ttl: 60_000, limit: 120 }]),
    PrismaModule,
    SecurityModule,
    AuthModule,
    UsersModule,
    RolesModule,
    PermissionsModule,
    CategoriesModule,
    ProductsModule,
    VariantsModule,
    CustomersModule,
    SuppliersModule,
    PurchasesModule,
    SalesModule,
    ReportsModule,
    WarehousesModule,
    InventoryModule,
    AuditModule,
    FilesModule,
    NotificationsModule,
    HealthModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    // Toda petición autenticada se ejecuta dentro de una unidad de trabajo con contexto RLS (ADR 046).
    { provide: APP_INTERCEPTOR, useClass: TenantContextInterceptor },
  ],
})
export class AppModule {}

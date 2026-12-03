import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { LoggerModule } from "nestjs-pino";
import { loadEnv } from "./config/env";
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
import { ReportsModule } from "./modules/reports";
import { WarehousesModule } from "./modules/warehouses";
import { InventoryModule } from "./modules/inventory";
import { PrismaModule } from "./infrastructure/prisma/prisma.module";
import { SecurityModule } from "./common/security/security.module";

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        // Nunca registrar credenciales, tokens ni cookies (AGENTS §6 y §10).
        redact: {
          paths: ["req.headers.authorization", "req.headers.cookie", "req.body.password"],
          censor: "[REDACTED]",
        },
      },
    }),
    ThrottlerModule.forRoot([
      { name: "default", ttl: 60_000, limit: 120 },
      { name: "login", ttl: 15 * 60 * 1000, limit: loadEnv().LOGIN_THROTTLE_LIMIT },
    ]),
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
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}

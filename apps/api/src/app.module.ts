import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { LoggerModule } from "nestjs-pino";
import { loadEnv } from "./config/env";
import { AuthModule } from "./modules/auth/auth.module";
import { HealthModule } from "./modules/health/health.module";
import { UsersModule } from "./modules/users/users.module";
import { AuditModule } from "./modules/audit/audit.module";
import { FilesModule } from "./modules/files/files.module";
import { NotificationsModule } from "./modules/notifications/notifications.module";
import { PrismaModule } from "./infrastructure/prisma/prisma.module";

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
    AuthModule,
    UsersModule,
    AuditModule,
    FilesModule,
    NotificationsModule,
    HealthModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}

import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { loadEnv } from "../../config/env";
import { AuditModule } from "../audit/audit.module";
import { AuthService } from "./application/auth.service";
import { PasswordService } from "./application/password.service";
import { SessionService } from "./application/session.service";
import { AuthController } from "./presentation/auth.controller";
import { JwtStrategy } from "./infrastructure/jwt.strategy";

@Module({
  imports: [
    PassportModule,
    AuditModule,
    JwtModule.register({
      secret: loadEnv().JWT_SECRET,
      signOptions: { algorithm: "HS256" },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, PasswordService, SessionService, JwtStrategy],
  exports: [AuthService, PasswordService, SessionService],
})
export class AuthModule {}

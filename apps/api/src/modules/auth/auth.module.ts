import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { loadEnv } from "../../config/env";
import { AuditModule } from "../audit";
import { OrganizationsModule } from "../organizations/organizations.module";
import { AuthService } from "./application/auth.service";
import { SessionService } from "./application/session.service";
import { AuthController } from "./presentation/auth.controller";
import { IdentityStrategy } from "./infrastructure/identity.strategy";
import { JwtStrategy } from "./infrastructure/jwt.strategy";

@Module({
  imports: [
    PassportModule,
    AuditModule,
    OrganizationsModule,
    JwtModule.register({
      secret: loadEnv().JWT_SECRET,
      signOptions: { algorithm: "HS256" },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, SessionService, JwtStrategy, IdentityStrategy],
  exports: [AuthService, SessionService],
})
export class AuthModule {}

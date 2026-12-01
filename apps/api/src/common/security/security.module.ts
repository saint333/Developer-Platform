import { Global, Module } from "@nestjs/common";
import { PasswordService } from "./password.service";

/** Servicios de seguridad compartidos por auth, users y el resto de módulos. */
@Global()
@Module({
  providers: [PasswordService],
  exports: [PasswordService],
})
export class SecurityModule {}

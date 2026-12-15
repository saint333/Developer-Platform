import { Module } from "@nestjs/common";
import { loadEnv } from "../../config/env";
import { LogMailService, MailService } from "./mail.service";
import { ResendMailService } from "./resend-mail.service";

/**
 * Elige el transporte según `MAIL_PROVIDER`: `log` escribe el mensaje en el log (desarrollo y CI)
 * y `resend` usa la API HTTP de Resend, que también cae al log si falta la clave.
 */
@Module({
  providers: [
    {
      provide: MailService,
      useFactory: (): MailService =>
        loadEnv().MAIL_PROVIDER === "log" ? new LogMailService() : new ResendMailService(),
    },
  ],
  exports: [MailService],
})
export class MailModule {}

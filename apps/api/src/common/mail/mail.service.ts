import { Injectable, Logger } from "@nestjs/common";

/** Mensaje de correo que la plataforma puede enviar. */
export interface MailMessage {
  to: string;
  subject: string;
  /** Texto plano. Se envía siempre: es el contenido que funciona sin HTML. */
  text: string;
  html?: string;
}

/**
 * Puerto de envío de correo. El resto de la aplicación no conoce el proveedor.
 * Implementado por `ResendMailService`; en pruebas se sustituye por un doble.
 */
export abstract class MailService {
  abstract send(message: MailMessage): Promise<void>;
}

/**
 * Sin proveedor configurado: escribe el correo en el log y sigue. Permite arrancar y probar el
 * flujo en local sin cuenta ni clave. Nunca registra secretos distintos del propio enlace.
 */
@Injectable()
export class LogMailService extends MailService {
  private readonly logger = new Logger(LogMailService.name);

  send(message: MailMessage): Promise<void> {
    this.logger.warn(
      `Correo no enviado (sin MAIL_PROVIDER): to=${message.to} subject="${message.subject}"\n${message.text}`,
    );
    return Promise.resolve();
  }
}

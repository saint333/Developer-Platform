import { Injectable, Logger } from "@nestjs/common";
import { loadEnv } from "../../config/env";
import { LogMailService, MailMessage, MailService } from "./mail.service";

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const TIMEOUT_MS = 10_000;

/**
 * Envía correo con la API HTTP de Resend. No usa SDK: una petición `fetch` evita una dependencia
 * y funciona en cualquier runtime de Node 18 o superior.
 *
 * Si no hay clave configurada delega en `LogMailService`: el entorno local queda utilizable sin
 * proveedor y el flujo de recuperación se puede probar leyendo el enlace en el log.
 */
@Injectable()
export class ResendMailService extends MailService {
  private readonly logger = new Logger(ResendMailService.name);
  private readonly fallback = new LogMailService();

  async send(message: MailMessage): Promise<void> {
    const env = loadEnv();
    if (!env.RESEND_API_KEY) {
      return this.fallback.send(message);
    }

    const response = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.MAIL_FROM,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        ...(message.html ? { html: message.html } : {}),
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!response.ok) {
      // El cuerpo puede contener datos del destinatario: se registra solo el estado.
      this.logger.error(`Resend rechazó el envío: estado ${String(response.status)}`);
      throw new Error("No se pudo enviar el correo");
    }
  }
}

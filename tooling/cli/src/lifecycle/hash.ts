import { createHash } from "node:crypto";

/**
 * SHA-256 hexadecimal del contenido, con la misma codificación que usa la escritura (UTF-8).
 * Se usa para la línea base y para detectar modificaciones locales (ADR 033).
 */
export function sha256(content: string): string {
  return createHash("sha256").update(content, "utf8").digest("hex");
}

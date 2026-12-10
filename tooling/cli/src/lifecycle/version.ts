/**
 * Versión de la plataforma que se registra en `platform.lock.json` (ADR 033).
 *
 * El CLI se distribuye desde el repositorio y todavía no tiene versión publicada (ADR 032), así
 * que la plataforma se identifica con `0.0.0`. `version.test.ts` exige que estos valores coincidan
 * con `tooling/cli/package.json`: al versionar el CLI hay que actualizar ambos en el mismo cambio.
 */
export const PLATFORM_VERSION = "0.0.0";

/** Paquete que genera la aplicación; se registra junto a su versión. */
export const GENERATOR_PACKAGE = "@saint333/create-app";

export const GENERATOR_VERSION = "0.0.0";

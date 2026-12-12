/**
 * Versión de la plataforma que se registra en `platform.lock.json` (ADR 033).
 *
 * Coincide con la versión publicada del CLI (ADR 038). `version.test.ts` exige que estos valores
 * coincidan con `tooling/cli/package.json`: al versionar el CLI hay que actualizar ambos en el
 * mismo cambio.
 */
export const PLATFORM_VERSION = "0.1.1";

/** Paquete que genera la aplicación; se registra junto a su versión. */
export const GENERATOR_PACKAGE = "create-saintstack-app";

export const GENERATOR_VERSION = "0.1.1";

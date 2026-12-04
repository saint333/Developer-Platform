/** Configuración de integración: solo `*.integration.spec.ts`, contra PostgreSQL dedicada (TEST_DATABASE_URL). */
const base = require("./jest.config.js");

/** @type {import('jest').Config} */
module.exports = {
  ...base,
  testRegex: ".*\\.integration\\.spec\\.ts$",
  testPathIgnorePatterns: [],
};

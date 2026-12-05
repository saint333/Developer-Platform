/** Pruebas del backend con Jest + ts-jest (ADR 008 y 010). */
/**
 * - `pnpm test`: unitarias. Excluye `*.integration.spec.ts`.
 * - `pnpm run test:integration`: solo `*.integration.spec.ts`, contra PostgreSQL dedicada
 *   (exige TEST_DATABASE_URL). Ver scripts en package.json.
 * @type {import('jest').Config}
 */
module.exports = {
  moduleFileExtensions: ["js", "json", "ts"],
  rootDir: "src",
  testRegex: ".*\\.spec\\.ts$",
  testPathIgnorePatterns: ["\\.integration\\.spec\\.ts$"],
  transform: { "^.+\\.ts$": ["ts-jest", { isolatedModules: true }] },
  testEnvironment: "node",
  collectCoverageFrom: ["**/*.ts", "!**/*.module.ts", "!main.ts"],
};

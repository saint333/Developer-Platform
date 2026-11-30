/** Pruebas del backend con Jest + ts-jest (ADR 008 y 010). */
/** @type {import('jest').Config} */
module.exports = {
  moduleFileExtensions: ["js", "json", "ts"],
  rootDir: "src",
  testRegex: ".*\.spec\.ts$",
  transform: { "^.+\.ts$": ["ts-jest", { isolatedModules: true }] },
  testEnvironment: "node",
  collectCoverageFrom: ["**/*.ts", "!**/*.module.ts", "!main.ts"],
};

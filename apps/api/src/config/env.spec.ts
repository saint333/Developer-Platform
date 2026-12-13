import { loadEnv } from "./env";

const base = {
  DATABASE_URL: "postgresql://user:pass@localhost:5432/db?schema=public",
  JWT_SECRET: "x".repeat(32),
};

const production = { ...base, NODE_ENV: "production", COOKIE_SECURE: "true", REQUIRE_RLS: "true" };

describe("loadEnv (AUD-018)", () => {
  it("exige cookies Secure en producción", () => {
    expect(() =>
      loadEnv({ ...production, COOKIE_SECURE: "false" }),
    ).toThrow(/COOKIE_SECURE/);
    expect(loadEnv(production).COOKIE_SECURE).toBe(true);
  });

  it("exige RLS en producción y lo deja opcional fuera de ella (ADR 046)", () => {
    expect(() => loadEnv({ ...base, NODE_ENV: "production", COOKIE_SECURE: "true" })).toThrow(
      /REQUIRE_RLS/,
    );
    expect(loadEnv(production).REQUIRE_RLS).toBe(true);
    expect(loadEnv(base).REQUIRE_RLS).toBe(false);
    expect(loadEnv({ ...base, REQUIRE_RLS: "true" }).REQUIRE_RLS).toBe(true);
  });

  it("rechaza comodines de CORS en producción", () => {
    expect(() =>
      loadEnv({
        ...production,
        API_CORS_ORIGIN: "https://*.example.com",
      }),
    ).toThrow(/API_CORS_ORIGIN/);
  });

  it("interpreta TRUST_PROXY de forma explícita y segura por defecto", () => {
    expect(loadEnv(base).TRUST_PROXY).toBe(false);
    expect(loadEnv({ ...base, TRUST_PROXY: "1" }).TRUST_PROXY).toBe(1);
    expect(loadEnv({ ...base, TRUST_PROXY: "loopback" }).TRUST_PROXY).toBe("loopback");
    expect(loadEnv({ ...base, TRUST_PROXY: "true" }).TRUST_PROXY).toBe(true);
  });
});

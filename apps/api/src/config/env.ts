import { resolve } from "node:path";
import { config } from "dotenv";
import { z } from "zod";

// Carga el .env de la raíz antes de leer nada. Va aquí (y no en main.ts) porque los decoradores
// leen la configuración al importar módulos. Las variables del entorno tienen prioridad.
config({ path: resolve(__dirname, "../../../../.env"), quiet: true });

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  API_PORT: z.coerce.number().int().positive().default(4000),
  API_CORS_ORIGIN: z.string().min(1).default("http://localhost:3000"),
  DATABASE_URL: z.string().startsWith("postgresql://"),
  JWT_SECRET: z.string().min(32, "JWT_SECRET debe tener al menos 32 caracteres"),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  REFRESH_TTL_DAYS: z.coerce.number().int().positive().default(14),
  COOKIE_SECURE: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
  LOGIN_THROTTLE_LIMIT: z.coerce.number().int().positive().default(5),
  FILES_STORAGE_DIR: z.string().min(1).default("./storage"),
  FILES_MAX_SIZE_BYTES: z.coerce.number().int().positive().default(5 * 1024 * 1024),
  /** single: una organización predeterminada sin selector. multi: X-Organization-Id validado (ADR 026). */
  TENANCY_MODE: z.enum(["single", "multi"]).default("single"),
});

export type Env = z.infer<typeof envSchema>;

/** Valida las variables de entorno al arrancar. Falla rápido si algo falta. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Configuración de entorno inválida: ${fields}`);
  }
  return parsed.data;
}

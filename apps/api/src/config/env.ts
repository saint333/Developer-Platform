import { resolve } from "node:path";
import { config } from "dotenv";
import { z } from "zod";

// Carga el .env de la raíz antes de leer nada. Va aquí (y no en main.ts) porque los decoradores
// leen la configuración al importar módulos. Las variables del entorno tienen prioridad.
config({ path: resolve(__dirname, "../../../../.env"), quiet: true });

/**
 * Valor para `app.set("trust proxy")` de Express. Solo se acepta una configuración explícita:
 * false (sin proxy), true (confiar en el primero), un número de saltos, o subredes/nombres de
 * confianza (`loopback`, `linklocal`, `uniquelocal`, IP/CIDR). Así `req.ip` no se puede falsificar
 * con X-Forwarded-For cuando no hay proxy delante.
 */
const trustProxy = z
  .string()
  .default("false")
  .transform((value): boolean | number | string => {
    if (value === "false") return false;
    if (value === "true") return true;
    if (/^\d+$/.test(value)) return Number(value);
    return value;
  });

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    API_PORT: z.coerce.number().int().positive().default(4000),
    API_CORS_ORIGIN: z.string().min(1).default("http://localhost:3000"),
    /** Conexión de la aplicación: rol de runtime sujeto a RLS (ADR 046). */
    DATABASE_URL: z.string().startsWith("postgresql://"),
    /** Conexión administrativa para migraciones y seeds. Si falta, se usa DATABASE_URL. */
    MIGRATE_DATABASE_URL: z.string().startsWith("postgresql://").optional(),
    /**
     * Exige que la conexión de la aplicación esté sujeta a RLS (sin superusuario, sin BYPASSRLS y
     * sin ser propietaria de las tablas protegidas). Por defecto solo en producción.
     */
    REQUIRE_RLS: z.enum(["true", "false"]).optional(),
    JWT_SECRET: z.string().min(32, "JWT_SECRET debe tener al menos 32 caracteres"),
    JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
    REFRESH_TTL_DAYS: z.coerce.number().int().positive().default(14),
    COOKIE_SECURE: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
    LOGIN_THROTTLE_LIMIT: z.coerce.number().int().positive().default(5),
    /** Proveedor de correo. `resend` usa la API HTTP; sin clave se escribe en el log. */
    MAIL_PROVIDER: z.enum(["resend", "log"]).default("resend"),
    RESEND_API_KEY: z.string().min(1).optional(),
    MAIL_FROM: z.string().min(3).default("SaintStack <onboarding@resend.dev>"),
    /** URL pública de la web: base del enlace de recuperación de contraseña. */
    WEB_ORIGIN: z.url().default("http://localhost:3000"),
    PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().positive().default(30),
    FILES_STORAGE_DIR: z.string().min(1).default("./storage"),
    FILES_MAX_SIZE_BYTES: z.coerce.number().int().positive().default(5 * 1024 * 1024),
    /** single: una organización predeterminada sin selector. multi: X-Organization-Id validado (ADR 026). */
    TENANCY_MODE: z.enum(["single", "multi"]).default("multi"),
    TRUST_PROXY: trustProxy,
  })
  .superRefine((value, context) => {
    if (value.NODE_ENV === "production" && !value.COOKIE_SECURE) {
      context.addIssue({
        code: "custom",
        path: ["COOKIE_SECURE"],
        message: "COOKIE_SECURE debe ser true en producción",
      });
    }
    if (value.NODE_ENV === "production" && value.REQUIRE_RLS !== "true") {
      context.addIssue({
        code: "custom",
        path: ["REQUIRE_RLS"],
        message: "REQUIRE_RLS debe ser true en producción: el runtime tiene que estar sujeto a RLS",
      });
    }
    if (value.NODE_ENV === "production" && value.API_CORS_ORIGIN.includes("*")) {
      context.addIssue({
        code: "custom",
        path: ["API_CORS_ORIGIN"],
        message: "API_CORS_ORIGIN no puede contener comodines en producción",
      });
    }
  });

export type Env = Omit<z.infer<typeof envSchema>, "REQUIRE_RLS"> & { REQUIRE_RLS: boolean };

/** Valida las variables de entorno al arrancar. Falla rápido si algo falta. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Configuración de entorno inválida: ${fields}`);
  }
  return {
    ...parsed.data,
    REQUIRE_RLS:
      parsed.data.REQUIRE_RLS === undefined
        ? parsed.data.NODE_ENV === "production"
        : parsed.data.REQUIRE_RLS === "true",
  };
}

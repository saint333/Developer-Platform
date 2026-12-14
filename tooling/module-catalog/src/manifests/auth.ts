import { defineModule } from "../contract.js";

export const authManifest = defineModule({
  id: "auth",
  name: "Autenticación",
  description:
    "Inicio y cierre de sesión, refresh rotativo, sesiones y cambio de contraseña (ADR 007).",
  version: "0.1.0",
  category: "core",
  status: "stable",
  dependencies: {
    required: [{ id: "audit" }, { id: "organizations" }],
  },
  backend: {
    nestModule: "AuthModule",
    files: [
      "apps/api/src/modules/auth/application/auth.service.spec.ts",
      "apps/api/src/modules/auth/application/auth.service.ts",
      "apps/api/src/modules/auth/application/password-reset.service.spec.ts",
      "apps/api/src/modules/auth/application/password-reset.service.ts",
      "apps/api/src/modules/auth/application/session.service.integration.spec.ts",
      "apps/api/src/modules/auth/application/session.service.spec.ts",
      "apps/api/src/modules/auth/application/session.service.ts",
      "apps/api/src/modules/auth/auth.module.ts",
      "apps/api/src/modules/auth/index.ts",
      "apps/api/src/modules/auth/infrastructure/csrf.guard.spec.ts",
      "apps/api/src/modules/auth/infrastructure/csrf.guard.ts",
      "apps/api/src/modules/auth/infrastructure/identity.strategy.ts",
      "apps/api/src/modules/auth/infrastructure/jwt.strategy.ts",
      "apps/api/src/modules/auth/presentation/auth.controller.spec.ts",
      "apps/api/src/modules/auth/presentation/auth.controller.ts",
      "apps/api/src/modules/auth/presentation/dto/change-password.dto.ts",
      "apps/api/src/modules/auth/presentation/dto/login.dto.ts",
      "apps/api/src/modules/auth/presentation/dto/password-reset.dto.ts",
      "apps/api/src/modules/auth/presentation/dto/session-context.dto.ts",
      "apps/api/src/modules/auth/presentation/dto/session-response.dto.ts",
      "apps/api/src/modules/auth/presentation/dto/token-response.dto.ts",
    ],
    controllers: ["AuthController"],
    services: ["AuthService", "SessionService"],
    providers: ["JwtStrategy", "IdentityStrategy"],
    guards: ["CsrfGuard"],
    dtos: ["LoginDto", "ChangePasswordDto"],
  },
  frontend: {
    files: [
      "apps/web/features/auth/api.ts",
      "apps/web/features/auth/auth-provider.tsx",
      "apps/web/features/auth/can.tsx",
      "apps/web/features/auth/login-form.tsx",
      "apps/web/features/auth/organization-selector.test.tsx",
      "apps/web/features/auth/organization-selector.tsx",
      "apps/web/features/auth/require-auth.tsx",
    ],
    components: ["AuthProvider", "Can", "LoginForm", "RequireAuth", "OrganizationSelector"],
    services: ["apps/web/features/auth/api.ts"],
  },
  database: {
    models: ["Session", "PasswordResetToken"],
    relations: ["Session → User", "PasswordResetToken → User"],
    migrations: ["20261130004323_init_core", "20261214000750_add_password_reset_tokens"],
  },
  security: {
    policies: ["access token corto en cookie HttpOnly", "refresh rotativo revocable"],
    protectedResources: ["sesiones", "credenciales"],
    authentication: "required",
    organizationContext: "optional",
    isolation: "user",
    tenancyModes: ["single", "multi"],
  },
  configuration: {
    envVars: [
      {
        name: "JWT_SECRET",
        required: true,
        description: "Clave de firma de los tokens (mínimo 32 caracteres).",
      },
      {
        name: "JWT_ACCESS_TTL_SECONDS",
        required: false,
        description: "Vida del access token; 900 por defecto.",
      },
      {
        name: "REFRESH_TTL_DAYS",
        required: false,
        description: "Vida del refresh token; 14 días por defecto.",
      },
      {
        name: "COOKIE_SECURE",
        required: false,
        description: "Exige cookies Secure; obligatorio en producción.",
      },
      {
        name: "LOGIN_THROTTLE_LIMIT",
        required: false,
        description: "Intentos de login permitidos por ventana.",
      },
      {
        name: "MAIL_PROVIDER",
        required: false,
        description:
          "Transporte del correo de recuperación: resend usa la API HTTP y cae al log si falta la clave; log escribe en el log (ADR 047).",
      },
      {
        name: "RESEND_API_KEY",
        required: false,
        description: "Clave de Resend para enviar correos reales; sin ella el mensaje va al log.",
      },
      {
        name: "MAIL_FROM",
        required: false,
        description: "Remitente del correo de recuperación.",
      },
    ],
  },
  quality: {
    unitTests: [
      "apps/api/src/modules/auth/application/auth.service.spec.ts",
      "apps/api/src/modules/auth/application/session.service.spec.ts",
      "apps/api/src/modules/auth/infrastructure/csrf.guard.spec.ts",
      "apps/api/src/modules/auth/presentation/auth.controller.spec.ts",
    ],
    integrationTests: ["apps/api/src/modules/auth/application/session.service.integration.spec.ts"],
    docs: ["docs/modules/core.md", "docs/decisions/007-authentication.md"],
  },
});

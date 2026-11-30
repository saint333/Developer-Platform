# ADR 010: Alcance y decisiones de FASE 3 (Backend Core)

- **Estado:** Aceptado
- **Fecha:** 2026-11-29

## Decisión

Librerías (una por responsabilidad, verificadas contra NestJS 12.6.x):

| Responsabilidad | Librería | Versión |
|---|---|---|
| Estrategia JWT | `@nestjs/passport`, `passport`, `passport-jwt`, `@nestjs/jwt` | 12.0.2, 0.7.0, 4.0.1, 12.0.5 |
| Hash de contraseñas | `argon2` (Argon2id) | 0.45.2 |
| Rate limiting y límite de intentos de login | `@nestjs/throttler` | 6.8.0 |
| Logs | `nestjs-pino` + `pino` + `pino-http` | 5.3.2, 10, 11 |
| Swagger/OpenAPI | `@nestjs/swagger` | 12.1.3 |
| Validación de entrada y de configuración | `zod` (ya presente) | 4.6.7 |
| Tests backend | Jest + `ts-jest` + `@nestjs/testing` + `supertest` (ADR 008) | 30 / 29 / 12.6.3 |

- **Rate limiting:** `@nestjs/throttler` con almacenamiento en memoria. Límite global por IP y límite estricto en login. No se añade Redis (AGENTS §2) hasta que haya varias instancias.
- **CSRF y origen:** las rutas que usan cookies (`/auth/refresh`, `/auth/logout`) exigen cabecera `X-CSRF-Token` que coincide con la cookie `csrf_token` no HttpOnly (patrón *double submit cookie*), y validan que `Origin` esté en `API_CORS_ORIGIN`. Las rutas con `Authorization: Bearer` no usan cookies y no necesitan CSRF.
- **Sesiones:** cada login crea una fila `Session` con refresh token aleatorio; en BD se guarda solo su hash SHA-256. Cada refresh rota el token y, si se reutiliza uno ya rotado, se revoca toda la familia de sesión.
- **Access token:** JWT HS256 de 15 minutos, firmado con `JWT_SECRET` (mínimo 32 caracteres), validado en cada petición. Se revisa que la sesión siga activa para permitir revocación inmediata.
- **Permisos:** `Permission` (formato `recurso.acción`), `Role` configurable en datos y tabla de unión. Un guard lee `@RequirePermissions(...)` y comprueba en backend.
- **Auditoría:** tabla `AuditLog` escrita por un servicio público del módulo `audit`; los módulos le envían eventos, no escriben sus tablas.
- **Notificaciones internas:** tabla `Notification` por usuario, con listado y marcado como leída.
- **Archivos:** almacenamiento local en disco (`FILES_STORAGE_DIR`) detrás de una interfaz `FileStorage`. Validación de tipo MIME y tamaño máximo. Proveedor S3 **pendiente**: se añadirá cuando haya un despliegue que lo requiera.
- **Organizaciones:** **no implementadas en FASE 3.** El plan dice "si se requiere en el alcance inicial", y AGENTS §9 indica que solo se diseñan para existir. Ninguna tabla de negocio tendrá `organizationId` hasta que exista ADR de multiempresa (ADR 006). Estrategia de multi-tenant: pendiente.
- **Health:** `/health` (liveness) y `/health/ready` (comprueba la conexión con PostgreSQL).
- **Validación compartida:** `packages/validation` se crea en FASE 3 solo si hay esquemas usados por web y api; se decide en la implementación.

## Alternativas evaluadas

- **class-validator / class-transformer:** válidos con NestJS, pero duplicarían Zod, que ya es el estándar del proyecto. Descartados.
- **Redis para throttling:** necesario con varias instancias. Sin necesidad concreta hoy, descartado (AGENTS §2).
- **Token CSRF en el servidor (synchronizer token):** requiere estado en servidor. El *double submit* basta junto con validación de origen y cookies `SameSite`.
- **S3 desde el inicio:** añade dependencia y credenciales sin un despliegue que lo necesite. Pospuesto tras la interfaz `FileStorage`.
- **Organizaciones completas:** fuera de alcance según AGENTS §9 y el plan.

## Motivo

Mantener la fase dentro de su alcance, con una sola librería por responsabilidad y decisiones revisables tras un despliegue real.

## Consecuencias

- **Tests (Jest en ESM):** los paquetes de NestJS 12 son ESM, así que el script `test` de `apps/api` ejecuta Jest con `node --experimental-vm-modules node_modules/jest/bin/jest.js`. Se verifica con Node 24.13 (Jest declara `>=24.0.0` como motor; no se ha probado una versión inferior). No se usa `NODE_OPTIONS` porque falla en Windows con pnpm.
- **Cobertura de seguridad:** pruebas de permisos (`PermissionsGuard`), CSRF, validación Zod, subida de archivos, rotación y reuso de refresh tokens (`SessionService`) y límite de intentos de login con 429 (`AuthController`).

- Hay que mantener un `JWT_SECRET` y `API_CORS_ORIGIN` explícitos en `.env`.
- El throttling en memoria no es compartido entre instancias.
- Los archivos quedan en disco local; un despliegue en contenedores necesitará volumen.
- Organizaciones y S3 quedan como pendientes documentados, no como funcionalidad.

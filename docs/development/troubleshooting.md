# Solución de problemas

## La API no arranca: configuración de entorno inválida

La API valida las variables al importar los módulos (`apps/api/src/config/env.ts`). El error
indica los campos inválidos; no muestra valores.

- `cp .env.example .env` en la raíz y completar los valores.
- `JWT_SECRET` debe tener al menos 32 caracteres.
- `DATABASE_URL` debe empezar por `postgresql://`.
- `COOKIE_SECURE` solo acepta `true` o `false`; usar `true` en producción (HTTPS).

## PostgreSQL no está disponible

```bash
docker compose up -d postgres
pnpm --filter @developer-platform/api run db:check
```

- El ejemplo usa el puerto **5433** para evitar conflictos con un PostgreSQL local en 5432.
- Si se cambia `POSTGRES_PORT`, actualizar también el puerto de `DATABASE_URL`.
- Revisar el estado con `docker compose ps` y los logs con `docker compose logs postgres`.

## Prisma no encuentra el cliente generado

```bash
pnpm --filter @developer-platform/api run db:generate
```

El cliente se genera en `apps/api/src/infrastructure/prisma/generated/client`. Si cambió el
schema, crear y aplicar una migración nueva; no editar migraciones ya aplicadas:

```bash
pnpm --filter @developer-platform/api run db:migrate
```

## El seed falla por falta de contraseña

`SEED_ADMIN_PASSWORD` es obligatoria y debe tener al menos 8 caracteres. Definirla en `.env`
y ejecutar:

```bash
pnpm --filter @developer-platform/api run db:seed
```

El seed es idempotente: hace upsert de permisos, del rol `SUPER_ADMIN` y del administrador.
No cambia la contraseña de un usuario que ya existe.

## Los tests de la API fallan al resolver dependencias de Nest

Los tests unitarios usan mocks y no levantan la base de datos. Si aparece
`Nest can't resolve dependencies`, añadir el provider que falta al `TestingModule` del test
(por ejemplo `SessionService` en `auth.controller.spec.ts`). No se debe desactivar el guard
ni el provider en producción para que el test pase.

## Los tests dejan procesos abiertos

El script usa `node --experimental-vm-modules` porque Jest 30 y el proyecto son ESM/CJS
híbridos. Cerrar la app en `afterAll` y no dejar timers activos. Para localizar el origen:

```bash
pnpm --filter @developer-platform/api exec node --experimental-vm-modules \
  node_modules/jest/bin/jest.js --detectOpenHandles
```

## Un endpoint devuelve 403 aunque el usuario tenga el rol

- El permiso debe existir como dato (`permissions`) y estar asignado al rol.
- El access token carga los permisos al emitirse y la sesión se valida en cada petición. Si se
  cambiaron permisos, volver a iniciar sesión para obtener un token con el estado nuevo.
- Comprobar el endpoint en Swagger (`/docs`) y el permiso declarado con
  `@RequirePermissions`.

## Un endpoint con cookies devuelve 403 CSRF

`/auth/refresh` y `/auth/logout` exigen el patrón double-submit: la cookie `csrf_token` debe
reenviarse en la cabecera `x-csrf-token`, y el `Origin` debe coincidir con `API_CORS_ORIGIN`.
El resto de endpoints autenticados usan `Authorization: Bearer` y no requieren CSRF.

## Storybook no arranca o no encuentra estilos

```bash
pnpm run storybook
```

- El Storybook es único en la raíz y lee historias de `packages/ui` y `packages/layouts`.
- Las historias importan `@developer-platform/ui/styles.css`; si faltan estilos, verificar
  que ese paquete está construido (`pnpm run build`).

## Puerto ocupado

- Web: 3000; API: `API_PORT` (4000 por defecto); Storybook: 6006; PostgreSQL: 5433.
- Cambiar el puerto en `.env` (API) o detener el proceso que lo ocupa. En Windows:
  `netstat -ano | grep <puerto>` y luego `taskkill //PID <pid> //F` desde Git Bash.

## Rutas y archivos en Windows

Los comandos del proyecto usan bash (Git Bash) incluso en Windows. Usar `/` en las rutas y
`rm`/`mv`/`cp`; `\` se interpreta como escape. Los scripts `clean` y las rutas de
`FILES_STORAGE_DIR` son relativas al directorio de la API.

# Instalación local

## Requisitos

- Node.js 24 (mínimo `>=20.19`, según `engines` de la raíz).
- pnpm 11.24.0 (fijado en `packageManager`). Activar con `corepack enable` o `npm i -g pnpm@11.24.0`.
- Docker con Docker Compose, para PostgreSQL.

## Pasos

1. Instalar dependencias:

   ```bash
   pnpm install
   ```

2. Crear el archivo de entorno local (no se versiona) y revisar los valores:

   ```bash
   cp .env.example .env
   ```

3. Levantar PostgreSQL:

   ```bash
   docker compose up -d postgres
   ```

4. Generar el cliente Prisma y comprobar la conexión:

   ```bash
   pnpm --filter @developer-platform/api run db:generate
   pnpm --filter @developer-platform/api run db:check
   ```

5. Verificar el monorepo:

   ```bash
   pnpm run lint
   pnpm run typecheck
   pnpm run build
   ```

## Solución de problemas

- **Puerto 5432 ocupado:** otro servicio local usa el puerto. Cambiar `POSTGRES_PORT` y la
  `DATABASE_URL` en `.env` (el ejemplo usa 5433).
- **Error de configuración de entorno:** la API valida `.env` al arrancar y lista las variables
  inválidas (`apps/api/src/config/env.ts`).

Comandos completos y su estado de verificación: `docs/development/commands.md`.

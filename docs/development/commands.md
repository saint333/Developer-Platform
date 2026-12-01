# Comandos de desarrollo

Todos los comandos se ejecutan desde la raíz del repositorio, salvo que se indique lo contrario.

## Raíz (Turborepo)

| Comando | Qué hace | Estado |
|---|---|---|
| `pnpm install` | Instala dependencias del workspace | Verificado |
| `pnpm run build` | Compila todos los paquetes y apps | Verificado |
| `pnpm run lint` | ESLint en todos los workspaces | Verificado |
| `pnpm run typecheck` | `tsc --noEmit` en todos los workspaces | Verificado |
| `pnpm run test` | Ejecuta `test` de cada workspace | Verificado: 51 pruebas Jest en `apps/api` (11 suites) y 44 de `packages/ui` (13 archivos, Vitest + RTL) |
| `pnpm run storybook` | Storybook en `http://localhost:6006` | Definido; no ejecutado en esta sesión |
| `pnpm run build:storybook` | Build estático en `storybook-static/` | Verificado |
| `pnpm run dev` | Arranca `dev` de las apps (persistente) | Verificado: web en `:3000`, API en `:4000` (`GET /health` → 200) |
| `pnpm run clean` | Limpia artefactos y `node_modules` | Definido; no ejecutado |

## Base de datos (`apps/api`)

| Comando | Qué hace | Estado |
|---|---|---|
| `docker compose up -d postgres` | Levanta PostgreSQL 17 en el puerto `POSTGRES_PORT` | Verificado |
| `pnpm --filter @developer-platform/api run db:generate` | Genera el cliente Prisma | Verificado |
| `pnpm --filter @developer-platform/api run db:check` | Comprueba la conexión real con PostgreSQL | Verificado |
| `pnpm --filter @developer-platform/api run db:migrate` | Crea y aplica migraciones de desarrollo | Verificado: `20261130004323_init_core` y `20261201025739_add_catalog` aplicadas |
| `pnpm --filter @developer-platform/api run db:seed` | Crea permisos, rol `SUPER_ADMIN` y administrador | Verificado con `SEED_ADMIN_PASSWORD` definida; idempotente |

## Design System

| Comando | Qué hace | Estado |
|---|---|---|
| `pnpm --filter @developer-platform/ui run test` | Tests de primitivas y compuestos | Verificado |
| `pnpm --filter @developer-platform/ui run typecheck` | Typecheck del paquete UI (incluye historias) | Verificado |

Storybook usa un único `.storybook/` en la raíz y lee las historias de `packages/ui` y `packages/layouts`.
Las historias importan `@developer-platform/ui/styles.css`, que carga Tailwind y los tokens.

## Por aplicación

- API: `pnpm --filter @developer-platform/api run dev` (puerto `API_PORT`, por defecto 4000).
- Web: `pnpm --filter @developer-platform/web run dev` (puerto 3000).

## Notas

- El puerto 5432 puede estar ocupado por otros servicios locales. Por eso `.env.example` usa 5433.
- Los motores de Prisma y esbuild están autorizados en `pnpm-workspace.yaml` (`allowBuilds`).

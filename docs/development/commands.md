# Comandos de desarrollo

Todos los comandos se ejecutan desde la raíz del repositorio, salvo que se indique lo contrario.

## Raíz (Turborepo)

| Comando | Qué hace | Estado |
|---|---|---|
| `pnpm install` | Instala dependencias del workspace | Verificado |
| `pnpm run build` | Compila todos los paquetes y apps | Verificado |
| `pnpm run lint` | ESLint en todos los workspaces | Verificado |
| `pnpm run typecheck` | `tsc --noEmit` en todos los workspaces | Verificado |
| `pnpm run test` | Ejecuta `test` de cada workspace | Sin tests todavía: no ejecuta ninguna prueba (ADR 008, FASE 3) |
| `pnpm run dev` | Arranca `dev` de las apps (persistente) | Pendiente de verificación manual |
| `pnpm run clean` | Limpia artefactos y `node_modules` | Definido; no ejecutado |

## Base de datos (`apps/api`)

| Comando | Qué hace | Estado |
|---|---|---|
| `docker compose up -d postgres` | Levanta PostgreSQL 17 en el puerto `POSTGRES_PORT` | Verificado |
| `pnpm --filter @developer-platform/api run db:generate` | Genera el cliente Prisma | Verificado |
| `pnpm --filter @developer-platform/api run db:check` | Comprueba la conexión real con PostgreSQL | Verificado |
| `pnpm --filter @developer-platform/api run db:migrate` | Crea y aplica migraciones de desarrollo | Definido; sin migraciones todavía |

## Por aplicación

- API: `pnpm --filter @developer-platform/api run dev` (puerto `API_PORT`, por defecto 4000).
- Web: `pnpm --filter @developer-platform/web run dev` (puerto 3000).

## Notas

- El puerto 5432 puede estar ocupado por otros servicios locales. Por eso `.env.example` usa 5433.
- Los motores de Prisma y esbuild están autorizados en `pnpm-workspace.yaml` (`allowBuilds`).

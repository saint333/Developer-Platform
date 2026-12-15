# Comandos de desarrollo

Todos los comandos se ejecutan desde la raíz del repositorio, salvo que se indique lo contrario.

## Raíz (Turborepo)

| Comando | Qué hace | Estado |
|---|---|---|
| `pnpm install` | Instala dependencias del workspace | Verificado |
| `pnpm run build` | Compila todos los paquetes y apps | Verificado |
| `pnpm run lint` | ESLint en todos los workspaces | Verificado |
| `pnpm run typecheck` | `tsc --noEmit` en todos los workspaces | Verificado |
| `pnpm run test` | Ejecuta `test` de cada workspace | Verificado: 178 pruebas Jest unitarias en `apps/api` (26 suites; la integración va en `test:integration`), 47 de `packages/ui` (14 archivos, Vitest + RTL), 2 de `packages/api-client` y 28 de `apps/web` (11 archivos) |
| `pnpm run test:e2e` | Playwright contra `apps/web` en `http://localhost:3000` | Verificado: 8 pruebas en 5 archivos (`auth`, `organization-selector`, `business-flow`, `business-ui` y `users-and-permissions`) con API y PostgreSQL reales; el selector requiere `db:seed:e2e`. Se omiten sin `E2E_ADMIN_PASSWORD` |
| `pnpm run storybook` | Storybook en `http://localhost:6006` | Definido; no ejecutado en esta sesión |
| `pnpm run build:storybook` | Build estático en `storybook-static/` | Verificado |
| `pnpm run openapi:export` | Compila la API y exporta `packages/api-client/openapi.json` | Verificado |
| `pnpm run openapi:generate` | Genera los tipos del cliente desde OpenAPI | Verificado |
| `pnpm run openapi:check` | Regenera y falla si el contrato o los tipos no están sincronizados | Verificado |
| `pnpm run changeset` | Crea un changeset interactivo | Definido; no ejecutado |
| `pnpm run version-packages` | Aplica versiones y changelogs de Changesets | Definido; no ejecutado |
| `pnpm run release` | Publica paquetes con Changesets en GitHub Packages | Ejecutado por el trabajo `publish` de CI: `api-client@0.2.0`, `ui@0.1.2`, `layouts@0.1.2` |
| `pnpm run dev` | Arranca `dev` de las apps y `tsc --watch` de `ui`, `layouts` y `api-client` (persistente) | Verificado: web en `:3000`, API en `:4000` (`GET /health` → 200) |
| `pnpm run clean` | Limpia artefactos y `node_modules` | Definido; no ejecutado |
| `pnpm --filter create-saintstack-app run build` | Compila el CLI generador a `tooling/cli/dist` | Verificado (ADR 017) |
| `pnpm --filter create-saintstack-app run test` | Pruebas del generador (composición Prisma, migraciones, seed, `AppModule`, navegación, rutas seguras, escritura atómica, pruebas condicionales, matriz Tier 1 y ciclo de vida) | Verificado: 203 pruebas en 25 archivos |
| `pnpm --filter @saint333/module-catalog run test` | Contrato, catálogo, resolver y verificación de manifiestos contra el repositorio | Verificado: 51 pruebas en 6 archivos |
| `pnpm run test:scripts` | Pruebas de los scripts de empaquetado (`fix-esm-imports`) | Verificado: 4 pruebas |
| `pnpm run check:esm` | Importa `ui`, `layouts` y `api-client` como ESM desde el workspace; `--packed` verifica también los `.tgz` (usar `node scripts/check-esm.mjs --packed`) | Verificado: 3 paquetes en workspace y empaquetados |
| `bash scripts/verify-generated-app.sh <nombre> <módulos> [dir]` | Genera, instala desde `.tgz` locales, migra, siembra, compila y arranca una aplicación; comprueba health y login (Tier 2) | Verificado con `core,products` sobre PostgreSQL 17 |
| `node tooling/cli/dist/index.js <nombre> [--template=app] [--modules=a,b] [--tenancy=single\|multi] [--out=<dir>] [--preview] [--no-git] [--no-install]` | Genera un proyecto independiente (backend, web, Prisma, migraciones, seed, navegación y configuración) desde el catálogo y escribe `platform.config.json` con los módulos resueltos | Verificado: `core,products` (145 archivos más la línea base, 13 modelos, 3 migraciones) y `core` + 9 módulos de negocio (250 archivos, 21 modelos, 8 migraciones); instalación, migraciones en PostgreSQL 17, seed, typecheck, tests y build en verde |
| `node tooling/cli/dist/index.js <nombre> --preview` | Muestra archivos, modelos, migraciones y advertencias sin escribir nada | Verificado |
| `node tooling/cli/dist/index.js --list-modules` | Lista presets y módulos reales con categoría, versión y dependencias | Verificado (ADR 028) |
| `node tooling/cli/dist/index.js --plan --modules=a,b [--tenancy=single|multi]` | Resuelve la composición sin generar: selección pedida, añadidos, advertencias y orden, validando el modo de tenancy (`multi` por defecto) | Verificado |
| `node tooling/cli/dist/index.js --validate-config <ruta>` | Valida un `platform.config.json` contra el catálogo, el nombre y la plantilla | Verificado |
| `node tooling/cli/dist/saintstack.js doctor [--json] [--dir <ruta>]` | Estado de una aplicación generada: metadatos, integridad frente al lock, migraciones no declaradas y problemas; sale con `1` si hay problemas | Verificado |
| `node tooling/cli/dist/saintstack.js outdated [--json] [--offline] [--dir <ruta>]` | Compara los paquetes del lock con GitHub Packages y clasifica el riesgo (`patch`, `minor`, `major`) | Verificado |
| `node tooling/cli/dist/saintstack.js diff [--to <X.Y.Z>] [--json] [--dir <ruta>]` | Plan de tres vías contra la etiqueta `platform-v<X.Y.Z>` (por defecto la más reciente): qué se aplica, qué se elimina, qué se conserva y qué es conflicto; no escribe | Verificado: app intacta → 0 cambios; `README.md` personalizado → «conservar tus cambios»; versión inexistente → código `1` |
| `node tooling/cli/dist/saintstack.js upgrade [--to <X.Y.Z>] [--module <id>]... [--dry-run\|--check] [--migrate] [--backup <archivo>\|--allow-destructive] [--allow-major] [--json] [--dir <ruta>]` | Aplica el plan: altas, bajas y actualizaciones sin conflicto; copia previa, journal y restauración; conflictos intactos con `*.platform-new`; recalcula lock, línea base e historial; con `--migrate` aplica migraciones, verifica el esquema, regenera Prisma y sincroniza permisos | Verificado con PostgreSQL 17 real: app `core` → `--module=products --migrate` → 35 archivos, 4 migraciones nuevas aplicadas, `products.organization_id` presente, esquema sin deriva, cliente Prisma regenerado, typecheck/tests/build y listados HTTP en 200; segundo `upgrade` al día sin cambios ni borrados; migración destructiva → código `6` sin escribir |

| `node tooling/cli/dist/saintstack.js verify-backup --backup <archivo> [--database-url <url>] [--json]` | Restaura la copia en una base temporal aislada, valida tablas y `_prisma_migrations`, la elimina y devuelve la evidencia; sale con `6` si no puede verificar | Verificado con PostgreSQL 17 real: custom y SQL plano restaurados (23 tablas, 12 migraciones), copias corrupta/vacía/de otra base rechazadas, sin bases temporales residuales |

Códigos de salida del generador: `0` completado, `1` no se escribió nada, `2` proyecto escrito pero falló `pnpm install`. En `saint333`: `0` correcto o ya al día, `1` uso incorrecto o metadatos inválidos, `2` escritura fallida y revertida (o falló un paso posterior: Prisma/permisos), `3` conflictos sin sobrescribir, `4` salto de versión mayor sin `--allow-major`, `5` migración fallida o esquema desalineado, `6` migración destructiva sin copia ni autorización. Detalle en [cli.md](cli.md) y [generated-apps.md](generated-apps.md).

### Proyecto generado

Dentro del proyecto creado (fuera del monorepo, con sus propias dependencias):

| Comando | Qué hace |
|---|---|
| `cp .env.example .env` | Crea el entorno local; ajusta `POSTGRES_PORT` si 5433 está ocupado |
| `docker compose up -d postgres` | Levanta su PostgreSQL |
| `pnpm db:deploy` | Aplica las migraciones compuestas |
| `pnpm db:seed` | Crea permisos, roles de sistema (`SUPER_ADMIN` y `VIEWER`) y administrador (requiere `SEED_ADMIN_PASSWORD`) |
| `pnpm dev` | Arranca API y web |
| `pnpm -r run typecheck`, `pnpm -r run test`, `pnpm -r run build` | Verificaciones del proyecto |

Las pruebas transversales que dependen de varios módulos (`organization-isolation.integration.spec.ts`)
solo se copian cuando la composición incluye todos sus módulos; si no, la generación lo advierte.

### Verificación en CI

- `verify`: lint, typecheck, tests, integración, build, `check:esm`, Storybook y `openapi:check` en
  `ubuntu-latest`, más un negativo que comprueba que una composición inválida no escribe archivos.
- `rls-isolation`: PostgreSQL 17 con el rol `app_runtime`, `db:roles`, `db:check-rls`, las 17 pruebas
  de aislamiento y las de integración (ADR 046).
- `generated-app`: `core,products` y `core,inventory` pasan Tier 2 con PostgreSQL 17 y `.tgz`
  locales (sin credenciales de GitHub Packages).
- `upgrade-app`: ciclo completo sobre una app generada (migraciones, seed, upgrade, typecheck,
  tests, build, smoke HTTP y segundo upgrade) (ADR 037).
- `e2e`: API y web reales con PostgreSQL 17, semilla de E2E y las 8 pruebas de Playwright.
  La suite se ejecuta con el rol de pruebas del job, no contra el rol `app_runtime`.
- `dependency-review`: bloquea dependencias con vulnerabilidades conocidas en las PR.
- `compositions.yml` (programado): core en `single`, productos, inventario, compras, ventas,
  reportes y la composición `comercio`; esta última ejecuta la integración en una base dedicada.
  Detalle en [compositions.md](compositions.md).

## Registry (GitHub Packages)

Los paquetes publicables son `@saint333/*` y se publican en GitHub Packages (ADR 016). El workflow
`publish` versiona o publica en cada push a `main` usando `GITHUB_TOKEN`; no hay secretos en el
repositorio.

Para publicar desde local hace falta un PAT classic con `write:packages`:

```bash
NODE_AUTH_TOKEN=<pat> pnpm run release
```

Para consumir los paquetes desde otro proyecto, la autenticación va en el `.npmrc` de usuario, no en
el del proyecto (`pnpm` ignora credenciales de un `.npmrc` versionado):

```text
@saint333:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=<pat con read:packages>
```

La cuota gratuita es de 500 MB de almacenamiento y 1 GB de transferencia al mes, compartida con los
artefactos de Actions. Hay que borrar versiones antiguas para no agotarla.

### Consumir los paquetes

`ui`, `layouts` y `api-client` se publican compilados: `exports` apunta a `dist` (ESM y `.d.ts`),
así que el consumidor no compila TypeScript ajeno.

```tsx
import { Button } from "@saint333/ui";
import { DashboardLayout } from "@saint333/layouts";
import { createApiClient } from "@saint333/api-client";
import "@saint333/layouts/styles.css"; // incluye los estilos de @saint333/ui
```

El proyecto necesita el plugin `@tailwindcss/postcss` (o su equivalente) para procesar los estilos;
no hace falta configurar `@source`, las entradas de estilo ya declaran las fuentes de su paquete.

Para validar el artefacto sin publicar: `pnpm --filter @saint333/ui pack --pack-destination <dir>`
(y lo mismo con `layouts` y `api-client`) e instalar los `.tgz` en un proyecto aparte.

## Base de datos (`apps/api`)

| Comando | Qué hace | Estado |
|---|---|---|
| `docker compose up -d postgres` | Levanta PostgreSQL 17 en el puerto `POSTGRES_PORT` | Verificado |
| `pnpm --filter @saint333/api run db:generate` | Genera el cliente Prisma | Verificado |
| `pnpm --filter @saint333/api run db:check` | Comprueba la conexión real con PostgreSQL | Verificado |
| `pnpm --filter @saint333/api run db:migrate` | Crea y aplica migraciones de desarrollo | Verificado: `20261130004323_init_core` y `20261201025739_add_catalog` aplicadas |
| `pnpm --filter @saint333/api run db:deploy` | Aplica migraciones pendientes sin generar nuevas (CI y despliegue) | Verificado |
| `pnpm --filter @saint333/api run db:seed` | Crea permisos, roles de sistema (`SUPER_ADMIN` y `VIEWER`) y administrador | Verificado con `SEED_ADMIN_PASSWORD` definida; idempotente |
| `pnpm --filter @saint333/api run db:seed:e2e` | Datos de las E2E del selector: segunda organización, membresía y almacén propio | Verificado; idempotente; requiere el seed previo |
| `pnpm --filter @saint333/api run db:sync-permissions` | Solo upserts de permisos y de la composición de `SUPER_ADMIN` y `VIEWER` (sin usuarios ni datos de negocio); lo usa `saint333 upgrade --migrate` | Verificado (ADR 037 y ADR 039) |

Los tests se separan por nombre de archivo (fase 1):

- `pnpm run test` (en `apps/api`): unitarias. Excluye `*.integration.spec.ts`; no necesitan base de datos.
- `pnpm run test:integration` (en `apps/api`): solo `*.integration.spec.ts` (13 suites) contra PostgreSQL. Exige `TEST_DATABASE_URL` y falla con error explícito si no está; nunca se omite en silencio.

Usa una base dedicada de pruebas (nunca la de desarrollo). Ejemplo local, con contraseña en variable de entorno (no escribirla en archivos):

```bash
cd apps/api
export TEST_DATABASE_URL="postgresql://developer:$TEST_DB_PASSWORD@localhost:5434/developer_platform_test?schema=public"
export DATABASE_URL="$TEST_DATABASE_URL"
pnpm run test:integration
```

CI (`.github/workflows/ci.yml`) usa el PostgreSQL de servicio del propio job.

## Design System

| Comando | Qué hace | Estado |
|---|---|---|
| `pnpm --filter @saint333/ui run test` | Tests de primitivas y compuestos | Verificado |
| `pnpm --filter @saint333/ui run typecheck` | Typecheck del paquete UI (incluye historias) | Verificado |

Storybook usa un único `.storybook/` en la raíz y lee las historias de `packages/ui` y `packages/layouts`.
La historia `Foundations/Tokens` → `Light and Dark side by side` muestra ambos temas a la vez fijando `data-theme` por panel.
Las historias importan `@saint333/ui/styles.css`, que carga Tailwind y los tokens.

## Catálogo de módulos

`@saint333/module-catalog` (`tooling/module-catalog`) contiene el contrato, los manifiestos y el
resolver (ADR 028). El CLI lo consume; no hay catálogo duplicado. `platform.config.json` guarda
`tenancyMode` (`single` o `multi`); las configuraciones anteriores sin ese campo usan `multi`,
conforme al valor vigente de ADR 026.

| Comando | Qué hace | Estado |
|---|---|---|
| `pnpm --filter @saint333/module-catalog run build` | Compila el paquete a `dist` | Verificado |
| `pnpm --filter @saint333/module-catalog run test` | Contrato, validación, resolver, configuración, modos de tenancy e integridad de artefactos | Verificado: 6 archivos, 51 pruebas |
| `pnpm --filter @saint333/module-catalog run typecheck` | Typecheck del paquete | Verificado |

## Contrato y cliente API

`apps/api/src/openapi/document.ts` alimenta tanto Swagger como la exportación. El script de
exportación compila la API y no abre conexión a PostgreSQL. `packages/api-client` no importa
Prisma. `pnpm run openapi:check` es el gate que ejecuta CI.

## Por aplicación

- API: `pnpm --filter @saint333/api run dev` (puerto `API_PORT`, por defecto 4000).
- Web: `pnpm --filter @saint333/web run dev` (puerto 3000).
- E2E de negocio contra una aplicación ya arrancada:
  `E2E_BASE_URL=http://localhost:3000 E2E_API_URL=http://localhost:4000 E2E_ADMIN_PASSWORD=... pnpm exec playwright test e2e/business-flow.spec.ts`.
  Recorre compra, recepción, venta, inventario, reportes y aislamiento entre dos organizaciones.

## Notas

- El puerto 5432 puede estar ocupado por otros servicios locales. Por eso `.env.example` usa 5433.
- Si `next build` falla con `TurbopackInternalError: Failed to write app endpoint` y un proceso hijo
  `0xc0000142` al procesar CSS de `packages/layouts`, borra `apps/web/.next` y repite: es una entrada
  corrupta de la caché persistente de Turbopack, no un error de código.
- Los motores de Prisma y esbuild están autorizados en `pnpm-workspace.yaml` (`allowBuilds`).

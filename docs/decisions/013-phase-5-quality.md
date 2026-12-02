# ADR 013: Calidad y publicación (FASE 5)

- **Estado:** Aceptada
- **Fecha:** 2026-11-30
- **Fase:** FASE 5

## Contexto

La FASE 5 cubre E2E, OpenAPI, cliente API, Changesets, publicación privada y CI/CD. Antes de
implementarla se auditó el Design System de FASE 2 para evitar reimplementar componentes ya
existentes.

### Auditoría del Design System

| Nivel | Estado | Evidencia |
|---|---|---|
| Tokens y temas | Completo | `packages/design-system/src/tokens.css`, mapeo en `packages/config-tailwind` |
| Primitivas | Completo | 24 primitivas en `packages/ui/src/primitives/` |
| Compuestos | Completo | FormField, DataTable, Pagination, SearchBar, FilterPanel, PageHeader, StatCard, ChartCard, ConfirmDialog, EmptyState, ErrorState, LoadingState, FileUploader, DateRangePicker, BreadcrumbNavigation, CommandMenu, NotificationCenter y gráficos |
| Layouts | Completo | DashboardLayout, SettingsLayout y AuthLayout en `packages/layouts` |
| Storybook | Completo | 13 archivos de historias en un único `.storybook/`; Foundations/Tokens incluye la historia `Light and Dark side by side` (AGENTS.md §7) |
| Pruebas | Completo | Vitest + RTL; se añadieron pruebas de `CommandMenu` (filtrado, teclado y estado vacío) |

No se encontraron componentes duplicados ni huecos de catálogo. El único hueco funcional era la
ausencia de pruebas de `CommandMenu`; se cerró sin crear un componente nuevo ni duplicar su
historia de Storybook.

## Decisión

### OpenAPI y cliente API

- `apps/api/src/openapi/document.ts` es la única definición del documento OpenAPI. La usan tanto
  Swagger (`/docs`) como el script de exportación.
- `pnpm run openapi:export` compila la API y escribe `packages/api-client/openapi.json`. No
  arranca el servidor ni ejecuta hooks de inicialización, por lo que no necesita base de datos.
- `pnpm run openapi:generate` genera `packages/api-client/src/schema.d.ts` con
  `openapi-typescript@7.13.0`.
- `packages/api-client` expone un cliente tipado con `openapi-fetch@0.17.0`. La aplicación inyecta
  `baseUrl`, cabeceras y `fetch`; el paquete no lee variables de entorno ni importa Prisma.
- Los listados documentan `page`, `pageSize` y sus filtros con `@ApiQuery`; sin esa metadata el
  contrato generado perdía los parámetros de consulta.
- `pnpm run openapi:check` regenera ambos artefactos y falla si hay diferencias. CI lo ejecuta
  después del build.

Se eligió `openapi-typescript` + `openapi-fetch` frente a generar tipos a mano o acoplar el
frontend a los DTO de NestJS: producen solo tipos y un cliente ligero, mantienen el contrato REST
neutral y no filtran entidades Prisma.

### Changesets

- `@changesets/cli@3.1.0` y `.changeset/config.json` con `access: restricted`, `baseBranch: main`
  y versionado de paquetes privados (`privatePackages.version`).
- `pnpm run changeset`, `pnpm run version-packages` y `pnpm run release` delegan en Changesets.
- El primer changeset versiona `@saint333/api-client` como `minor`.

### CI

`.github/workflows/ci.yml` ejecuta lint, typecheck, tests, build, build de Storybook y
`openapi:check`.

### E2E

- `playwright.config.ts` arranca `apps/web` (o reutiliza un servidor existente) contra
  `http://localhost:3000`, con Chromium y un solo worker.
- `e2e/auth.spec.ts` cubre navegación protegida sin sesión, inicio de sesión, persistencia tras
  recarga, cierre de sesión y rechazo de credenciales inválidas. Sin `E2E_ADMIN_PASSWORD` (o
  `SEED_ADMIN_PASSWORD`) las pruebas se omiten, igual que la suite de integración de la API.
- El workflow añade el trabajo `e2e` con PostgreSQL 17, `db:deploy`, seed, arranque de la API y
  `pnpm run test:e2e`.

### Publicación privada

El registry es GitHub Packages con scope `@saint333` (ADR 016). El trabajo `publish` del workflow
versiona o publica con `changesets/action` y `GITHUB_TOKEN`. El alcance de FASE 4 se fijó en el ADR
015. La exportación recibe variables de entorno ficticias porque no abre conexión a PostgreSQL.

## Consecuencias

- Cambiar un endpoint, DTO o parámetro exige regenerar el contrato y el cliente en el mismo cambio;
  CI detecta el olvido.
- `apps/web` usa `@saint333/api-client` para login, refresh y logout en
  `features/auth/api.ts`. Conserva `credentials: "include"`, `cache: "no-store"` y la cabecera
  `x-csrf-token`; `apiRequest` sigue siendo el cliente de las demás peticiones.
- La publicación usa GitHub Packages (ADR 016): los paquetes publicables ya no son `private: true`
  y `publishConfig` apunta a `npm.pkg.github.com`. La primera publicación real la ejecutó el trabajo
  `publish` de CI (ver addendum y la sección de publicación).
- Verificación real del flujo: con las credenciales de desarrollo de `.env` (`SEED_ADMIN_*`, no
  versionado), `POST /auth/login` devuelve 200 y `GET /categories` y `GET /products` devuelven 200
  con token. La contraseña de desarrollo se regeneró y se aplicó con un script puntual porque el seed
  no actualiza un usuario existente (`upsert` con `update: {}`).
- `apps/web` tiene Vitest + RTL (mismas versiones que `packages/ui`). Pruebas del formulario de
  producto en `features/catalog/product-form.test.tsx`: 2 pruebas en verde.
- E2E con Playwright escrito y verificado: `e2e/auth.spec.ts`, 2 pruebas en verde contra API y
  PostgreSQL 17 reales. La recuperación de contraseña autoservicio sigue diferida (ADR 011).
- El body de `/auth/login` no aparecía en OpenAPI (`@Body` con `ZodValidationPipe` no se documenta
  solo). Se añadió `@ApiBody({ type: LoginDto })` y el contrato se regeneró, lo que permitió migrar
  `apps/web`.
- FASE 5 queda cerrada, con la verificación de registry pendiente indicada en el addendum. La primera publicación real se ejecutó con el trabajo `publish`
  (`@saint333/api-client@0.2.0`, `@saint333/ui@0.1.0`, `@saint333/layouts@0.1.0`) y los paquetes
  se distribuyen compilados (ver addendum).

## Addendum: artefactos publicables (2026-12-01)

Los paquetes exportaban TypeScript fuente, así que un proyecto fuera del monorepo no podía
consumirlos. Ahora `ui`, `layouts` y `api-client` compilan con `tsc -p tsconfig.build.json` a
`dist` (ESM + `.d.ts`), `exports`, `files` y `sideEffects` apuntan a `dist`, y el `build` de
Turborepo produce el artefacto antes de publicar. `ui` copia `styles.css` y `api-client` copia
`schema.d.ts`, que `tsc` no reemite.

En desarrollo se mantiene la experiencia anterior: `tsc --watch` en los tres paquetes y `dev`
dependiendo de `^build`. Storybook resuelve las fuentes por alias de Vite para conservar el hot
reload; el build de `apps/web` usa `dist`, que es el artefacto real.

Consumo de estilos: Tailwind 4 no escanea `node_modules`, así que `@saint333/ui/styles.css` y
`@saint333/layouts/styles.css` declaran `@source "./"` (el propio paquete en `src`/`dist`). Un
proyecto consumidor importa `@saint333/layouts/styles.css` (incluye los de `ui`) y necesita el
plugin `@tailwindcss/postcss`; `config-tailwind` declara `tailwindcss` como dependencia.

Validación real en un proyecto externo (Vite + React + TS, estricto, fuera del monorepo) con los
paquetes empaquetados: instalación correcta, `tsc --noEmit` sin errores contra las declaraciones
publicadas y build con las utilidades de `ui` y `layouts` y los tokens en el CSS resultante.

Queda pendiente la comprobación contra el registry con un token de `read:packages`, que no está
disponible en el entorno local (GitHub devuelve 403); el contenido validado es el mismo que publica
CI (`pnpm pack` sobre el workspace ya versionado).

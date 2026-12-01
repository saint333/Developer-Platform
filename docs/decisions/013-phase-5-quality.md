# ADR 013: Calidad y publicación (FASE 5)

- **Estado:** Aceptada parcialmente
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
| Storybook | Completo | 13 archivos de historias en un único `.storybook/` |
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
- El primer changeset versiona `@developer-platform/api-client` como `minor`.

### CI

`.github/workflows/ci.yml` ejecuta lint, typecheck, tests, build, build de Storybook y
`openapi:check`. La exportación recibe variables de entorno ficticias porque no abre conexión a
PostgreSQL.

## Consecuencias

- Cambiar un endpoint, DTO o parámetro exige regenerar el contrato y el cliente en el mismo cambio;
  CI detecta el olvido.
- `apps/web` sigue usando su cliente manual con manejo de refresh y CSRF. Migrarlo al paquete
  generado requiere conservar esa lógica de sesión y se hará cuando exista un consumidor que lo
  justifique; el paquete ya está listo para ese uso.
- La publicación privada sigue bloqueada hasta decidir el registry y disponer de credenciales. Los
  paquetes permanecen `private: true` y no se ejecuta `changeset publish`.
- E2E con Playwright no forma parte de esta porción: falta un entorno con credenciales de semilla y
  la recuperación de contraseña autoservicio sigue diferida (ADR 011). No se declara FASE 5
  terminada.

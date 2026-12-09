# Auditoría final de Fase 4 — Generador completo de aplicaciones

Fecha: 2026-12-08
Alcance: ADR 029 y `tooling/cli` (generación de aplicaciones por composición de módulos), con las
aplicaciones generadas ejecutadas de extremo a extremo.
Informe previo: `docs/audits/phase-4-application-generator.md`.

## 1. Resultado

**Clasificación: APROBADA CON PENDIENTES.**

La generación es determinista, no toca proyectos existentes, rechaza destinos y composiciones
inválidas y produce aplicaciones que se instalan, migran, siembran, compilan, pasan sus pruebas,
arrancan y funcionan en navegador en modo `single` y `multi`, incluido el aislamiento entre
organizaciones. Se encontraron y corrigieron **dos defectos concretos** (§9). Quedan pendientes no
bloqueantes de empaquetado ESM y verificación en CI/Linux (§11 y §12).

## 2. Entorno y método

- Windows 11, Node 24.13.0, pnpm 11.24.0, Docker 29.2.1 (PostgreSQL 17-alpine por aplicación).
- Aplicaciones generadas **fuera del monorepo**, en `%TEMP%/audit`, con `--no-git --no-install`.
- Navegador: Chromium de `@playwright/test` 1.65.2 (el del monorepo), mediante un script temporal
  fuera del repositorio; no se añadió ninguna dependencia ni archivo al proyecto.
- Datos multiempresa: el seed crea una organización; la segunda organización, su membresía y los
  productos de prueba se insertaron por SQL en la base temporal (la plataforma aún no tiene CRUD de
  organizaciones, ver §11).
- No se ejecutaron migraciones contra producción, no se borraron datos ni proyectos y no se hizo
  commit ni push.

## 3. Generación

| Comprobación | Comando | Resultado |
|---|---|---|
| Composición A (`core,products`, single) | `node tooling/cli/dist/index.js app-a --modules=core,products --tenancy=single --out=/tmp/audit/a1 --no-git --no-install` | 144 archivos, 13 modelos |
| Composición B (`core` + 9 módulos, multi) | `node tooling/cli/dist/index.js app-b --modules=core,products,inventory,customers,suppliers,purchases,sales,reports --tenancy=multi --out=/tmp/audit/b1 --no-git --no-install` | 250 archivos, 21 modelos |
| Determinismo | generar A dos veces y `diff -r` | Idénticas (144 archivos, sin diferencias) |
| Proyectos existentes intactos | hash MD5 de `/tmp/p7` y `/tmp/p8` antes y después de generar | Sin cambios (134 238 archivos) |
| Destino existente | regenerar sobre `a1/app-a` | Rechazado: «ya existe y no está vacío», sin escribir |
| Nombre con path traversal | `../evil` | Rechazado por validación de nombre |
| Módulo desconocido | `--modules=core,nope` | Rechazado con la lista de módulos |
| Dependencia incompleta | `--modules=sales` | Rechazado (relaciones del esquema incompletas), sin escribir; la carpeta de destino no se creó |
| Escritura atómica | revisión de `generation/files.ts` | `mkdtemp` en un directorio hermano, comprobación de contención de rutas, `renameSync` final y `rmSync` del staging ante error |
| Módulos no seleccionados | A: módulos, modelos, rutas, navegación, permisos y migraciones | Solo `core` + catálogo; no hay `sales`, `purchases`, `inventory`… ni sus tablas, rutas, entradas de menú o permisos |
| Imports al monorepo | grep de `workspace:`, `@saint333/config-`, rutas al repositorio | Ninguno en fuentes ni en `package.json`; `@saint333/*` con versiones publicadas fijas (`ui`/`layouts` 0.1.1, `api-client` 0.2.0) |
| Migraciones parciales | A: 3 migraciones (`init_core`, `add_catalog`, `add_multi_tenancy`) | Ninguna sentencia de tablas de módulos no incluidos |
| Seed | `db:seed` dos veces en A | Idempotente: 1 usuario, 1 organización |
| Permisos | tabla `permissions` de A | Solo `audit`, `files`, `roles`, `users`, `categories`, `products` |
| `.env.example` / `.npmrc` | revisión | Solo marcadores locales; `.npmrc` declara el registry y no contiene token |
| Pruebas del generador | `pnpm --filter @saint333/create-app test` | 7 archivos, 63 pruebas en verde |

La regeneración después de las correcciones (§9) difiere exactamente en los dos archivos
corregidos: el generador propaga los cambios y no introduce variaciones adicionales.

## 4. Instalación, base de datos y compilación

Ambas aplicaciones: `pnpm install` desde GitHub Packages, `docker compose up -d` con puertos
propios (5438 y 5439), `.env` copiado de `.env.example` con `API_PORT` 4200/4201,
`NEXT_PUBLIC_API_URL` correspondiente y `SEED_ADMIN_PASSWORD`.

| | A (`single`) | B (`multi`) |
|---|---|---|
| `pnpm install` | OK (23,9 s, `prisma generate` incluido) | OK (24,3 s) |
| `pnpm run db:deploy` | 3 migraciones aplicadas | 8 migraciones aplicadas |
| `pnpm run db:seed` | Administrador + organización predeterminada | Ídem |
| `pnpm run typecheck` (api + web) | OK | OK |
| `pnpm run test` API (Jest) | 12 suites, 66 pruebas | 18 suites, 110 pruebas |
| `pnpm run test` web (Vitest) | 2 archivos, 3 pruebas | 8 archivos, 17 pruebas |
| `pnpm run build` | API + web, 4 rutas | API + web, 10 rutas |

## 5. Ejecución en desarrollo

- A: API 4200 (`/health` 200), web 3000; rutas `/`, `/catalog/products`, `/catalog/categories`.
- B: API 4201 (`/health` 200), web 3000; las 9 rutas de los módulos más `/`.
- Los scripts `dev` de cada aplicación arrancan sin pasos manuales adicionales.

## 6. Validación en navegador (Playwright)

Modo `single` (A), 9 comprobaciones en verde:

1. Formulario de inicio de sesión visible en una ruta protegida.
2. Login con las credenciales del seed.
3. Cabecera y tabla de productos.
4. **Sin selector de organización** (ni `#organization-selector` ni combobox «Organización»).
5. Alta de producto desde el formulario (SKU, nombre, precio).
6. Navegación a Categorías.
7. Vuelta a Productos con el producto creado visible.
8. La sesión sobrevive a una recarga (cookie de refresh).
9. Logout devuelve al formulario de acceso.

Todas las llamadas van a la API configurada (`localhost:4200`): `/auth/login`,
`/organizations/me`, `/organizations/context`, `/categories`, `/products`, `/auth/refresh`,
`/auth/logout`.

Modo `multi` (B), 6 comprobaciones en verde:

1. Login.
2. Selector visible con las dos organizaciones del usuario.
3. Los datos mostrados corresponden a la organización activa.
4. Cambio de organización: se muestran los datos de la nueva y desaparecen los de la anterior.
5. La organización elegida se conserva tras recargar.
6. Manipular `sessionStorage` con una organización sin membresía **no** muestra sus datos ni la
   acepta el selector: la aplicación vuelve a una organización autorizada.

## 7. Aislamiento y seguridad (API de B)

20 de 20 comprobaciones correctas:

| Comprobación | Resultado |
|---|---|
| Productos con `X-Organization-Id` de A / de B | Solo los de esa organización |
| Organización sin membresía | **403** (antes 401, ver §9) |
| Modo multi sin cabecera | **400** |
| Leer, editar y cambiar estado de un producto de otra organización | 404 |
| Escritura con `organizationId` ajeno en el cuerpo | Se guarda en la organización de la cabecera; no aparece en la otra |
| Producto con categoría de otra organización | 404 «Categoría no encontrada» (FK compuesta `organization_id, category_id`) |
| Reportes de la organización propia / ajena | 200 / 403 |
| Subida de archivo y listado por organización | A ve su archivo; B no lo lista |
| Lectura y descarga de un archivo de otra organización | 404 / 404 |

La composición Prisma usa claves compuestas `(organization_id, id)` en categorías y productos, de
modo que las referencias cruzadas no son representables en la base de datos.

## 8. Generador y archivos

Sin hallazgos bloqueantes. Observaciones:

- La regla de atomicidad y la comprobación de contención de rutas están en `generation/files.ts`;
  un fallo deja el destino inexistente o intacto, nunca a medias.
- Cuando falta una dependencia entre módulos, el error que se muestra es el del esquema
  («Relación incompleta en …»), no el de la dependencia de catálogo. Rechaza correctamente y no
  escribe nada; el mensaje puede ser más directo (§11).
- `apps/web/next.config.ts`, `postcss.config.mjs`, `tsconfig` y `vitest.config.ts` son archivos
  compartidos que se copian tal cual; cualquier cambio en el monorepo se propaga a las nuevas
  generaciones (comprobado con las dos correcciones de §9).

## 9. Defectos encontrados y correcciones

### 9.1 El frontend generado ignoraba `NEXT_PUBLIC_API_URL` del `.env` raíz

- **Síntoma:** con `API_PORT=4200` y `NEXT_PUBLIC_API_URL=http://localhost:4200` en `.env`, el
  bundle compilado contenía `http://localhost:4000` y el login fallaba (la app llamaba a otra API).
- **Causa:** Next.js carga `.env` desde `apps/web`; el proyecto tiene un único `.env` en la raíz
  que sí leía la API (`apps/api/src/config/env.ts`) pero no el frontend.
- **Corrección:** `apps/web/next.config.ts` carga `../../.env` con `process.loadEnvFile` (protegido
  con `existsSync`) y expone `NEXT_PUBLIC_API_URL` en `env`, con el valor por defecto anterior.
- **Verificación:** el bundle pasa a contener `localhost:4200`; el login de la app A funciona y las
  aplicaciones regeneradas incluyen el archivo corregido. El monorepo no cambia de
  comportamiento: su `.env` declara el mismo `http://localhost:4000` que el valor por defecto.

### 9.2 Un 403/400 de la organización se convertía en 401

- **Síntoma:** una petición con `X-Organization-Id` de una organización sin membresía devolvía
  `401` en lugar de `403`; sin cabecera en modo multi devolvía `401` en lugar de `400`.
- **Causa:** `JwtAuthGuard.handleRequest` convertía en `UnauthorizedException` cualquier error de la
  estrategia, incluidos los `ForbiddenException`/`BadRequestException` que lanza
  `OrganizationContextService.resolve`.
- **Efecto:** el cliente interpretaba un problema de autorización como sesión caducada e intentaba
  refrescar y reintentar; el diagnóstico y la revocación de membresías quedaban enmascarados.
- **Corrección:** el guard relanza los `HttpException` de la estrategia y solo responde 401 cuando
  no hay usuario ni error. Se añadió `jwt-auth.guard.spec.ts` (4 pruebas).
- **Verificación:** la API devuelve 403 y 400; Jest 20 suites/122 pruebas; lint, typecheck y build
  del monorepo en verde.

## 10. Paquetes publicados (`@saint333/ui`)

- `@saint333/ui@0.1.1` se publica como ESM (`"type": "module"`) con imports relativos **sin
  extensión** en `dist` (`export { cn } from "./lib/utils"`).
- Node no resuelve esas rutas: `import("@saint333/ui")` falla con `ERR_MODULE_NOT_FOUND`. Los
  bundlers (Turbopack, Vite) sí las resuelven, por eso las aplicaciones y Storybook funcionan.
- Vitest externaliza las dependencias por defecto, así que necesita `server.deps.inline` para
  transformarlas. **Comprobado que sigue siendo necesario:** al quitar la opción en la app A, sus
  2 archivos de pruebas fallan con `ERR_MODULE_NOT_FOUND`; al restaurarla, 3 pruebas en verde.
- `@saint333/layouts@0.1.1` tiene el mismo patrón.
- No se modificó el empaquetado: cambiarlo exige publicar versiones nuevas y no forma parte de esta
  auditoría. Queda como pendiente (§11) sin romper a los consumidores actuales.

## 11. Pendientes

1. **Empaquetado ESM de los paquetes publicados.** Emitir imports con extensión (o un build dual)
   para eliminar `server.deps.inline` de los proyectos generados. Requiere nuevas versiones y
   publicación; hasta entonces el workaround debe quedarse.
2. **Verificación en CI/Linux** del build con Turbopack (el fallo de Windows documentado era una
   caché corrupta, ver `docs/audits/phase-4-application-generator.md`).
3. **Mensaje de dependencia faltante** en el CLI: indicar el módulo que falta en lugar del error de
   relaciones del esquema.
4. **CRUD de organizaciones.** Para validar el selector con varias organizaciones hubo que crear la
   segunda por SQL; la API solo expone `context` y `me`.
5. **`@saint333/config-tailwind`** figura como dependencia de ejecución de `@saint333/ui` (0.0.1);
   funciona, pero es una dependencia de build.

## 12. Riesgos

- **Deriva del generador:** copia archivos reales del backend y del frontend; un refactor futuro del
  monorepo puede romper la composición. Mitigado por las 63 pruebas del CLI y por la verificación
  de contrato del catálogo, pero la integridad de los manifiestos es descriptiva.
- **Versiones fijas:** las aplicaciones generadas consumen versiones publicadas; una corrección en
  la plataforma no llega hasta publicar y regenerar.
- **Node ≥ 22:** `process.loadEnvFile` exige Node 20.12+; el `engines` del proyecto ya exige ≥ 22.
- **Caché de Turbopack en Windows:** puede dejar una entrada corrupta tras un fallo del proceso
  hijo; se documentó el borrado de `.next` en `docs/development/commands.md`.

## 13. Verificaciones del monorepo tras las correcciones

| Comando | Resultado |
|---|---|
| `pnpm typecheck` | 11/11 tareas |
| `pnpm lint` | 11/11 tareas |
| `pnpm test` | 10/10 tareas; API 20 suites y 122 pruebas |
| `pnpm build` | 7/7 tareas |

## 14. Estado de las aplicaciones generadas

| | A — `core,products` (single) | B — `core` + 9 módulos (multi) |
|---|---|---|
| Archivos / modelos | 144 / 13 | 250 / 21 |
| Migraciones | 3 | 8 |
| API | 12 suites, 66 pruebas | 18 suites, 110 pruebas |
| Web | 2 archivos, 3 pruebas | 8 archivos, 17 pruebas |
| Build | 4 rutas | 10 rutas |
| Navegador | 9 comprobaciones en verde | 6 comprobaciones en verde |
| Aislamiento | No aplica (single) | 20/20 comprobaciones |

## 15. Recomendación

Aprobar la Fase 4 **con pendientes**: la generación, la ejecución y el aislamiento están verificados
de extremo a extremo y los dos defectos encontrados están corregidos y cubiertos por pruebas. Antes
de considerar cerrada la publicación de paquetes conviene resolver el empaquetado ESM (§11.1) y
verificar el build en CI/Linux (§11.2). Los cambios de esta auditoría están sin commit, a la espera
de autorización.

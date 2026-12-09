# Fase 5 — Endurecimiento, calidad y distribución: diagnóstico y plan

Fecha: 2026-12-08
Alcance: diagnóstico del estado real del repositorio tras Fase 4 y plan de trabajo de Fase 5.
Este documento **no implementa cambios**: no hay commits, pushes, publicaciones ni migraciones.
Informe precedente: `docs/audits/2026-12-auditoria-final-fase-4.md` (APROBADA CON PENDIENTES).

## 1. Resumen ejecutivo

La base de Fase 4 es sólida y reproducible: el catálogo de 19 módulos coincide con
`apps/api/src/modules`, el resolver es determinista, la generación escribe de forma atómica y las
composiciones grandes componen esquema, migraciones, seed, `AppModule` y navegación sin fugas de
módulos no seleccionados. Las verificaciones del monorepo siguen en verde.

El diagnóstico encuentra **un defecto funcional nuevo de severidad alta** y varios de menor
severidad que la auditoría de Fase 4 no cubría:

1. **Cierre de identidad incompleto (alta).** Algunas selecciones que omiten `core` fallan al
   generar: `--modules=sales` termina en `OrganizationMember.user` y `Session.user`; `--modules=users`
   termina en `UserRole.role`. No todas fallan: `users,roles,permissions,organizations` previsualiza
   correctamente porque aporta esos modelos. La causa es el modelo de datos: `users` y `roles` tienen
   una dependencia mutua a nivel de modelos, que no se expresa mediante dependencias direccionales
   de servicios. `planModules` inyecta `auth` en base a autenticación, pero no completa el conjunto
   de identidad.
2. **El empaquetado ESM sigue roto (confirmado, no solo documentado).** `import()` de
   `packages/ui/dist/index.js` falla con `ERR_MODULE_NOT_FOUND`; lo mismo ocurre con `layouts`.
   Afecta a `.js` y a `.d.ts`, y obliga a mantener `server.deps.inline` en Vitest.
3. **El CLI miente cuando falla la instalación posterior a la escritura (media).** Si `pnpm install`
   falla, el mensaje dice «No se escribió ningún proyecto» aunque el proyecto ya está en disco. El
   fallo de `git init` sí está aislado y no produce ese mensaje.
4. **`@saint333/config-tailwind` publica rutas del monorepo (media-baja).** Su `index.css` contiene
   `@source "../ui/src"`, `@source "../layouts/src"` y `@source "../../apps/web"`, que no existen en
   un consumidor. No rompe el build (los paquetes declaran sus propias fuentes), pero es un artefacto
   incoherente.
5. **CI cubre el monorepo, no la aplicación generada como producto.** El workflow sí ejecuta las
   pruebas del CLI en Linux, pero no valida el artefacto ESM ni genera, instala y ejecuta una
   aplicación. Ya corre en `ubuntu-latest`, así que «verificar Linux» significa añadir esas
   comprobaciones, no cambiar de sistema.
6. **No existe documentación de distribución ni de ciclo de vida de una aplicación generada**, y el
   CLI es `private: true`: hoy no se puede instalar, solo ejecutar desde el repositorio.

**Clasificación propuesta: plan listo para autorización.** Las tareas de §6 están ordenadas por
prioridad y separadas en las que no requieren publicación (la mayoría) y las que sí (§13).

## 2. Método y entorno

- Windows 11, Node 24.13.0, pnpm 11.24.0. El diagnóstico no cambió de rama ni el árbol de trabajo
  (salvo este informe). La rama del repositorio en el momento del análisis era `main`.
- Lectura de `AGENTS.md`, `DEVELOPER-PLATFORM-ARCHITECTURE.md`, `plan_maestro.md`, ADR 026/028/029,
  auditorías de Fase 0–4 y configuración del monorepo.
- Comprobaciones **de solo lectura** sobre el código y ejecuciones que no escriben en el repositorio:
  `pnpm typecheck`, pruebas del CLI y del catálogo, planes y vistas previas del CLI, `import()`
  directo de los `dist`, `git status`.
- Único archivo temporal creado: `/tmp/cfg.json` (fuera del repositorio, para probar
  `--validate-config`). No se generó ninguna aplicación en disco, no se publicó nada y no se hizo
  commit.

## 3. Estado actual comprobado

| Área | Comprobación | Resultado |
|---|---|---|
| Monorepo | `pnpm typecheck` | 11/11 tareas en verde (10 desde caché) |
| CLI | `pnpm --filter @saint333/create-app test` | 7 archivos, 63 pruebas en verde |
| Catálogo | `pnpm --filter @saint333/module-catalog test` | 5 archivos, 44 pruebas en verde |
| Catálogo real | prueba de integridad frente a `apps/api/src/modules` | 19 manifiestos = 19 directorios |
| Plan `core` | `--plan --modules=core` | 9 módulos: `audit, organizations, permissions, users, roles, auth, notifications, files, health` |
| Plan `core,inventory` (multi) | `--plan` | Válido: 13 módulos (añade `categories`, `products`, `warehouses`) |
| Plan `core,customers,suppliers` (multi) | `--plan` | Válido: 11 módulos |
| Plan `core,purchases,suppliers` (multi) | `--plan` | Válido: 15 módulos |
| Plan composición completa (multi) | `--plan` | Válido: 18 módulos |
| Vista previa `core` | `--preview` en `single` y `multi` | 117 archivos, 11 modelos, 11 tablas, 2 migraciones; ambos modos válidos |
| Vista previa `core,inventory` | `--preview` | 168 archivos, 15 modelos, 15 tablas, 4 migraciones, sin escribir |
| Vista previa composición completa | `--preview` | 250 archivos, 21 modelos, 21 tablas, 8 migraciones (coincide con la auditoría de Fase 4) |
| Generación `--modules=sales` | `--preview` | **Falla**: `Relación incompleta en OrganizationMember.user` y `Session.user`; el conjunto de identidad parcial está incompleto |
| Generación `--modules=users` | `--preview` | **Falla**: `Relación incompleta en UserRole.role` |
| Generación `--modules=users,roles,permissions,organizations` | `--preview` | Válida: la inyección actual de `auth` completa las 9 tablas de identidad; demuestra que fallan las selecciones parciales, no todas las selecciones sin preset `core` |
| Generación `--modules=health` | `--preview` | **Falla**: «La composición no declara ninguna migración» |
| Módulo inexistente | `--plan --modules=core,nope` | Rechazo correcto con la lista de módulos disponibles |
| Nombre inválido | `../evil`, `MiApp` | Rechazo correcto por patrón de nombre |
| Plantilla inexistente | `--template=nope` | Rechazo correcto con las plantillas disponibles |
| `platform.config.json` inválido | `--validate-config` con clave extra | Rechazo correcto (`Unrecognized key: "extra"`) |
| ESM `ui` | `import('./packages/ui/dist/index.js')` | **`ERR_MODULE_NOT_FOUND`**: no resuelve `dist/lib/utils` |
| ESM `layouts` | `dist/index.js` | Mismo patrón (`export ... from "./nav"`) |
| Declaraciones | `packages/ui/dist/index.d.ts` | También sin extensión: `from "./lib/utils"` |
| Superficie de imports | recuento en fuentes | 184 especificadores relativos en `ui`, 15 en `layouts` |
| `api-client` | `dist/index.js` | Sin imports relativos (un solo archivo + `schema.d.ts`): no afectado |
| Vitest de consumidores | `apps/web/vitest.config.ts:12` | `server.deps.inline` con `ui`, `layouts`, `api-client`; se copia a las apps generadas vía `PLATFORM_CONFIGURATION_FILES` |
| CI | `.github/workflows/ci.yml` | Un solo workflow, `ubuntu-latest`, jobs `verify` (install, lint, typecheck, test, db:deploy, test:integration, build, storybook, openapi:check), `e2e` y `publish` |
| CI: artefactos | búsqueda de un paso de import/`pack` | **No existe** comprobación del artefacto ESM |
| CI: generador | búsqueda de generación en el workflow | **No existe** job que genere, instale y compile una aplicación |
| Organizaciones | `organizations.controller.ts` | Solo `GET /organizations/context` y `GET /organizations/me`; sin CRUD (pendiente conocido) |
| CLI publicable | `tooling/cli/package.json` | `"private": true`, `bin` definido: no se publica hoy |
| Versiones de paquetes | `PUBLISHED_VERSIONS` | Fijas en el generador: `ui` 0.1.1, `layouts` 0.1.1, `api-client` 0.2.0 (coinciden con los `package.json`) |
| `config-tailwind` | `packages/ui/src/styles.css:1`, `packages/config-tailwind/index.css` | `ui` lo importa en el CSS publicado; el config contiene `@source` del monorepo |
| `layouts` | `packages/layouts/src/styles.css` | Importa `@saint333/ui/styles.css` + `@source "./"`; no usa `config-tailwind` en runtime |
| Documentación de distribución | `docs/`, `tooling/cli/` | No hay guía de instalación del CLI, creación, composiciones, actualización ni errores; no hay `tooling/cli/README.md` |

## 4. Pendientes heredados de Fase 4

| # | Pendiente (auditoría Fase 4 §11) | Estado real comprobado | Se aborda en |
|---|---|---|---|
| 1 | Empaquetado ESM de `ui` y `layouts` | **Reproducido**: falla `import()` y las declaraciones también carecen de extensión | T-01, T-02, T-03 |
| 2 | Verificación en CI/Linux | El workflow existe y corre en Linux, pero no valida artefactos ni aplicaciones generadas | T-08, T-09 |
| 3 | Mensaje de dependencia faltante en el CLI | Peor de lo documentado: hay composiciones sin `core` que **no se pueden generar** (las de identidad parcial), no es solo el mensaje | T-04, T-05, T-06 |
| 4 | CRUD de organizaciones | Sigue ausente (`context` y `me` únicamente) | Fuera de alcance de Fase 5 (§12) |
| 5 | `@saint333/config-tailwind` como dependencia de ejecución | Analizado: debe seguir en `dependencies`; además publica `@source` del monorepo | T-12 (decisión), T-13 (limpieza) |

## 5. Problemas nuevos encontrados

### P-01 · El cierre de identidad no se puede expresar con dependencias direccionales (alta)

- **Síntoma:** `--modules=sales` (sin `core`) falla con `Relación incompleta en
  OrganizationMember.user` y `Session.user`; `--modules=users` falla con `UserRole.role`. En
  cambio, `users,roles,permissions,organizations` más la inyección actual de `auth` sí es válido:
  confirma que el problema es el cierre incompleto, no que todas las selecciones sin `core` fallen.
- **Causa:** los manifiestos declaran dependencias de *código* (servicios importados), pero el
  esquema impone dependencias de *modelo*: `users` aporta `User` y `UserRole`, y `UserRole` tiene
  una FK obligatoria a `Role`; `roles` declara `users`; `auth` aporta `Session`, con FK a `User`;
  `organizations` aporta `OrganizationMember`, con FK a `User`. Es decir, `users ↔ roles` es un
  ciclo a nivel de modelo que no se puede representar como aristas `A requiere B`.
- **Impacto:** el preset `core` lo oculta; las selecciones que incluyen `users` o `roles` sin el
  resto de la identidad no se pueden generar. `planModules` ya sintetiza `auth` (por la
  autenticación), pero no el resto de la identidad, así que la composición queda a medias.
- **Propuesta:** grupo de composición declarativo `identity` en el catálogo (módulos de identidad
  que entran y salen juntos), expandido por el resolver cuando la composición requiere
  autenticación, más una validación generador↔esquema que nombre módulo y modelo.

### P-02 · Mensaje engañoso si falla la instalación posterior a la escritura (media)

- `index.ts` envuelve generación, `initGit` e `installDependencies` en el mismo `try`; `initGit`
  tiene su propio `catch` y avisa sin abortar, pero un fallo de `installDependencies` llega al
  `catch` externo, que imprime «Generación cancelada. No se escribió ningún proyecto» aunque el
  proyecto ya está en disco. El usuario puede borrar o repetir sobre un directorio que sí existe.

### P-03 · `--plan` no muestra la selección pedida cuando se usa un preset (baja)

- `--plan --modules=core` imprime «Selección solicitada: audit, organizations, …». `planModules`
  sobrescribe `requested` con los módulos ya expandidos, así que se pierde que se pidió `core` y no
  se puede distinguir lo pedido de lo añadido por el preset.

### P-04 · Validaciones de entrada incompletas (baja)

- Una lista con formato inválido (`--modules=Core`) devuelve un mensaje genérico sin listar los
  módulos válidos, a diferencia del módulo desconocido, que sí los lista.
- `--validate-config` no comprueba que `template` exista en `tooling/templates`; la configuración
  «válida» puede fallar después al generar.
- No se rechazan nombres reservados del sistema (`node_modules`, `con`, `aux`, `nul`, `com1`…), que
  fallan más tarde y con peor mensaje.

### P-05 · `@saint333/config-tailwind` publica rutas del monorepo (media-baja)

- `packages/config-tailwind/index.css` contiene `@source "../ui/src"`, `@source "../layouts/src"` y
  `@source "../../apps/web"`. En `node_modules/@saint333/config-tailwind` esos directorios no
  existen. Hoy no rompe porque `ui` y `layouts` declaran `@source "./"` sobre su propio `dist`, pero
  el artefacto publicado describe rutas que no puede resolver, y un cambio futuro (por ejemplo,
  dejar de escanear `dist`) rompería estilos de forma silenciosa.

### P-06 · La integridad de manifiestos no cubre nombres de clases ni componentes (media)

- `backend.controllers/services/providers/guards/dtos` y `frontend.components` son cadenas que
  nadie verifica. `docs/architecture/module-contracts.md` ya lo reconoce como limitación. Un
  renombrado de clase deja el manifiesto válido y la documentación falsa.

### P-07 · `database.relations` no se valida contra el esquema (baja)

- Las cadenas `"Product → Category"` son documentación libre. Se pueden desviar del esquema sin que
  ninguna prueba falle.

### P-08 · CI no valida el producto que se distribuye (alta para confianza)

- No hay comprobación de que los paquetes publicados se puedan importar en Node ESM, ni de que una
  aplicación generada instale, migre, compile y arranque en Linux. La auditoría de Fase 4 lo hizo a
  mano en Windows; eso no es un gate.

### P-09 · No hay documentación de distribución y el CLI no es instalable (media)

- No existe guía de instalación, creación, selección de módulos y tenancy, validación de
  composición, vista previa, actualización de paquetes, mantenimiento de una aplicación generada ni
  resolución de errores. El README raíz menciona el CLI en un párrafo y el `README.md` que genera
  cada aplicación cubre solo la puesta en marcha. `tooling/cli` es privado y no tiene README propio.
- Además, el CLI resuelve la plantilla y los archivos fuente del repositorio (`repoRoot`), por lo que
  **no puede distribuirse como paquete npm sin empaquetar plantilla y código base**; instalarlo hoy
  significa clonar el repositorio. Esto debe decidirse explícitamente (T-14).

### P-10 · Detalles de la escritura atómica (baja)

- Si el destino existe vacío, `commit` lo elimina con `rmdirSync` antes del `rename`; un fallo del
  `rename` deja el directorio previo eliminado (el contenido era vacío, pero el estado cambia).
- Un proceso interrumpido deja directorios `.<nombre>.tmp-*` huérfanos en el padre; no hay limpieza
  ni aviso.

### P-11 · Composiciones mínimas sin definición (baja-media)

- `--modules=health` termina en «La composición no declara ninguna migración». No está definido si
  una aplicación sin esquema es un caso soportado o un error de uso; hoy es un error con un mensaje
  que no explica el requisito.

## 6. Propuesta técnica

### A. Empaquetado ESM (`@saint333/ui`, `@saint333/layouts`)

**Decisión propuesta:** mantener las fuentes como están (imports sin extensión, resueltos por
bundlers) y **normalizar el `dist` en el build**, añadiendo `.js` a los especificadores relativos de
los `.js` y `.d.ts` emitidos.

Alternativas evaluadas:

| Opción | Valoración |
|---|---|
| Añadir `.js` a los 199 imports de las fuentes (`NodeNext`) | Correcta a largo plazo, pero exige cambiar `moduleResolution` a `NodeNext` en dos paquetes, tocar 199 líneas y revalidar Next/Turbopack, Vite, Vitest y Storybook. Mayor superficie de regresión para el mismo resultado. |
| `rewriteRelativeImportExtensions` (TS 5.7+) | Requiere escribir `.ts`/`.tsx` en las fuentes (misma superficie que la opción anterior) y no aporta nada al consumidor que el paso de build no dé. |
| Empaquetar con `tsup`/Rollup a un único archivo | Añade dependencia y cambia la forma del artefacto (afecta a `@source`, a la resolución de CSS y al árbol de exports). Innecesario. |
| **Reescribir el `dist` tras `tsc` (elegida)** | Sin dependencias nuevas, sin tocar la API pública ni las fuentes; mismo resultado en Node, bundlers y Vitest. Riesgo acotado y verificable. |

Diseño:

1. `scripts/fix-esm-imports.mjs` (raíz, sin dependencias): recorre `dist/**/*.js` y `dist/**/*.d.ts`,
   reescribe solo especificadores relativos (`./`, `../`) que no terminen ya en una extensión, y
   **falla el build** si el destino no existe junto al archivo (`./x` → `x.js`). No toca
   especificadores desnudos, `node:`, `.css` ni `.json`.
2. `build` de `ui` y `layouts`: `tsc -p tsconfig.build.json && node ../../scripts/fix-esm-imports.mjs
   dist && cp src/styles.css dist/styles.css`.
3. Sin cambios en `exports`, `files`, `sideEffects` ni en la API pública: nadie tiene que cambiar
   imports.
4. Prueba permanente: `scripts/check-esm.mjs` que hace `import()` real de `@saint333/ui`,
   `@saint333/layouts` y `@saint333/api-client` (resolución de workspace) y falla con el mensaje
   original. Se ejecuta en CI tras `build`.
5. Verificación de artefacto real (CI): `pnpm pack` de los tres paquetes, instalación de los `.tgz`
   en un consumidor temporal y `import()` de cada uno.

**Versionado y publicación:** cambio de empaquetado sin cambio de API → **patch** con Changesets
(`ui` 0.1.2, `layouts` 0.1.2; `api-client` no se toca). Las aplicaciones ya generadas fijan 0.1.1 y
conservan su `server.deps.inline`: **no se ven afectadas**. Tras publicar 0.1.2:

- actualizar `PUBLISHED_VERSIONS` en `tooling/cli/src/generation/config-files.ts`;
- retirar `server.deps.inline` de `apps/web/vitest.config.ts` (y, por copia, de las nuevas
  generaciones), porque ya no hace falta;
- documentar la matriz de compatibilidad (0.1.1 → inline obligatorio; ≥ 0.1.2 → innecesario).

Sin autorización no se publica nada: las tareas T-01 a T-03 se entregan y verifican en local.

### B. CI/CD y Linux

El workflow existente ya es Linux. No se duplica: se amplía y se añade un job específico del
producto.

1. `verify` (existente): añadir `pnpm run check:esm` después de `build`.
2. Nuevo job `generated-app` (Linux + PostgreSQL 17 de servicio), sin depender del registry:
   - `pnpm --filter @saint333/create-app run build`;
   - `pnpm pack` de `ui`, `layouts`, `api-client` a un directorio de artefactos;
   - generar `core,products` con `--no-git --no-install`;
   - instalar con los `.tgz` locales (override de dependencias en el proyecto generado), `db:deploy`,
     `db:seed`, `typecheck`, `test`, `build`;
   - arrancar la API y comprobar `/health` y `POST /auth/login`;
   - comprobar que el HTML de web arranca y que `/` responde.
3. Nuevo workflow programado `compositions.yml` (`schedule` + `workflow_dispatch`): matriz de
   composiciones (Tier 3, §E) con Playwright para login, navegación y aislamiento multiempresa. Se
   separa para no alargar cada PR; `verify` sigue siendo el gate obligatorio.
4. Reutilización: un script `scripts/verify-generated-app.sh <composición> <tenancy>` compartido por
   el job de PR y el programado, para no escribir dos pipelines.
5. Opcional y justificado: `prisma validate` explícito antes de `db:generate`, y un `timeout-minutes`
   por job para evitar ejecuciones colgadas.

### C. Mejoras del CLI

1. **Errores con contexto y sin mentiras.** `GenerationError` pasa a llevar problemas tipados
   (`code`, `module`, `file`, `hint`). El CLI:
   - distingue «no se escribió nada» de «el proyecto se escribió, falló un paso posterior» e indica
     la ruta real y qué reintentar (`pnpm install`), con código de salida distinto;
   - imprime siempre «qué módulo / archivo / dependencia corregir», por ejemplo:
     `Falta una dependencia de composición: auth aporta Session → User, que pertenece a users.
     Añade users (o usa el preset core).`
2. **Cierre de identidad (P-01).** Grupo `identity` declarado en el catálogo y expandido por el
   resolver; el plan explica cada módulo añadido y su motivo. El generador valida además, antes de
   componer, que toda relación obligatoria del esquema tenga su modelo en la composición y traduce el
   fallo a módulos, no a campos de Prisma.
3. **Plan y validación.** `--plan` muestra la selección pedida (con presets) y la expandida por
   separado. `--validate-config` valida también la plantilla y el nombre, y avisa de módulos
   declarados que no son necesarios.
4. **Entrada.** Mensajes de módulo inválido con la lista de válidos; nombres reservados del sistema
   rechazados con un mensaje explícito; `--out` inexistente se crea (comportamiento actual
   documentado) y un destino no vacío se sigue rechazando.
5. **Escritura atómica.** No eliminar un destino vacío preexistente hasta que el `rename` pueda
   completarse; limpiar directorios de staging huérfanos del propio proceso; errores con la ruta que
   falló. Un fallo nunca deja un proyecto a medias (se mantiene la garantía actual, ya probada).
6. **Composiciones mínimas.** Decisión explícita: una aplicación sin ningún módulo con migraciones se
   rechaza con un mensaje que explique el requisito (en lugar del error actual de migraciones).

### D. Calidad de los manifiestos

Sin plugins ni generación dinámica: se refuerza la validación estática.

1. **Grupo de composición `identity`** (`auth`, `users`, `roles`, `permissions`, `organizations`)
   declarado una sola vez en el catálogo, con el motivo documentado en un ADR nuevo (el ciclo
   `users ↔ roles` a nivel de modelo lo justifica). Sustituye la inyección ad hoc de `auth`.
2. **Cierre de modelos.** Prueba del catálogo: para cada módulo, cada relación obligatoria de sus
   modelos debe pertenecer al propio módulo, a su grupo o a su cierre transitivo de dependencias. El
   fallo nombra módulo, modelo y campo.
3. **Nombres declarados.** `backend.controllers/services/providers/guards` deben aparecer como
   `class X` en los archivos del módulo; `dtos` como `class X`/`type X`; `frontend.components` como
   export en sus archivos. Verificación por lectura de texto, sin dependencias.
4. **Relaciones.** Cada `database.relations` (`A → B`) debe corresponder a modelos reales del
   esquema y a una relación declarada en Prisma.
5. **Restricciones ya cubiertas que se conservan:** existencia de rutas, páginas, tests,
   migraciones y documentación; navegación con icono y ruta; permisos en el seed; migraciones
   parciales (tabla creada por alguna migración); ausencia de artefactos de módulos no seleccionados;
   tenancy declarada y compatible con el modo.
6. **Comprobación de coherencia de versiones publicadas:** el generador y los `package.json` no
   pueden desviarse sin que una prueba lo diga.

### E. Matriz de composiciones

Tres niveles para no pagar el coste completo en cada PR:

| Nivel | Qué hace | Cuándo |
|---|---|---|
| **Tier 1** (segundos) | `--plan` + `planGeneration` en memoria: módulos resueltos, archivos, modelos, tablas, migraciones, navegación, permisos y ausencia de fugas | Cada PR (pruebas del CLI) |
| **Tier 2** (minutos) | Generar, instalar con `.tgz` locales, migrar, sembrar, typecheck, tests, build, arrancar API/web, health, login | Cada PR: una composición (`core,products`); programado: el resto |
| **Tier 3** (nightly) | Tier 2 + Playwright: login, navegación por los módulos y aislamiento multiempresa (403/400 y 404 cruzados) | Programado |

Composiciones (todas verificadas como **válidas** por el resolver salvo donde se indique):

| Composición | Tenancy | Módulos resueltos | Nivel | Estado hoy |
|---|---|---|---|---|
| `core` | single y multi | 9 | 1 y 2 | Resuelve y previsualiza |
| `core,products` | single | 11 | 1, 2 y 3 | Auditada de extremo a extremo en Fase 4 |
| `core,inventory` | multi | 13 | 1, 2 y 3 | Resuelve; vista previa válida; no verificada de extremo a extremo |
| `core,customers,suppliers` | multi | 11 | 1, 2 y 3 | Resuelve; no verificada |
| `core,purchases,suppliers` | multi | 15 | 1 y 3 | Resuelve; no verificada |
| `core` + 9 módulos de negocio | multi | 18 | 1 y 3 | Auditada en Fase 4 (250 archivos, 21 modelos) |
| **Inválidas** (control negativo) | — | — | 1 | `core,nope` (módulo desconocido), `health` solo (sin migraciones), identidad parcial (`users`), destino no vacío, nombre inválido, plantilla inexistente |

El modo multi de `core` se usa para verificar el aislamiento entre dos organizaciones. Los datos de
la segunda organización siguen requiriendo SQL/seed (P-09 y §12).

### F. Documentación y distribución

Nuevos documentos, dentro de `docs/development/` para respetar la estructura de AGENTS §14:

1. `docs/development/cli.md`: qué es el CLI, dónde vive, cómo se instala hoy (repositorio) y la
   decisión sobre distribución; `--list-modules`, `--plan`, `--preview`, `--validate-config`;
   selección de módulos y presets; elección de tenancy; matriz de composiciones válidas.
2. `docs/development/generated-apps.md`: qué es una aplicación generada y en qué se diferencia del
   repositorio de la plataforma; estructura; puesta en marcha; permisos y usuarios; actualización de
   paquetes `@saint333/*`; cómo recibir cambios de la plataforma (regenerar vs editar); qué no se
   debe tocar; checklist de verificación.
3. `docs/development/troubleshooting.md` (ampliar): `ERR_MODULE_NOT_FOUND` y `server.deps.inline`,
   credenciales de GitHub Packages, puerto 5433 ocupado, caché de Turbopack, migraciones
   desincronizadas, dependencia de composición faltante.
4. Actualizar `README.md` (tabla de documentación y estado), `docs/development/commands.md`
   (comandos nuevos y su estado real), `docs/architecture/module-contracts.md` (grupo `identity`,
   validaciones nuevas y limitaciones que se eliminan), `AGENTS.md` (estado de fase).
5. ADR nuevos: **030** empaquetado ESM y estrategia de publicación; **031** grupo de composición de
   identidad y cierre de modelos (o un único ADR si el alcance se reduce; se decide al implementar).
6. README propio del CLI (`tooling/cli/README.md`) con enlace a la guía, sin duplicar contenido.

### G. Dependencia `@saint333/config-tailwind` de `@saint333/ui`

Análisis: `packages/ui/src/styles.css` empieza con `@import "@saint333/config-tailwind"` y ese
archivo se copia tal cual a `dist/styles.css`. Cuando una aplicación hace
`@import "@saint333/ui/styles.css"`, **el pipeline de CSS del consumidor** (Tailwind/PostCSS) debe
resolver `@saint333/config-tailwind`. No es código que se ejecute en Node, pero sí un artefacto que
el consumidor necesita instalado para compilar estilos.

**Decisión propuesta:** mantenerlo en `dependencies`. Pasarlo a `devDependencies` rompería a los
consumidores actuales salvo que `ui` incruste el CSS en su build; pasarlo a `peerDependencies`
obligaría a cada consumidor a declararlo y también rompería. Se documenta el motivo.

Dos observaciones que sí conviene corregir:

- **Rutas `@source` del monorepo** (P-05): separar la configuración portable (Tailwind + tokens +
  tema) de las fuentes del workspace, o eliminar esos `@source` (son redundantes: `ui` y `layouts`
  ya declaran `@source "./"`). Cambio de CSS, sin cambio de API; patch de `config-tailwind`.
- `tailwindcss` figura como dependencia de `config-tailwind`, que es correcto: el `@import
  "tailwindcss"` del paquete debe resolverse aunque el consumidor tenga su propia copia. Se anota el
  riesgo de duplicar Tailwind si las versiones divergen (hoy todas fijan 4.3.5).

## 7. Tareas ordenadas por prioridad

| ID | Prioridad | Tarea | Archivos/paquetes | Depende de |
|---|---|---|---|---|
| T-01 | P0 | Script de normalización ESM + integración en los `build` de `ui` y `layouts`; pruebas del script (crea `scripts/`, que hoy no existe aunque `AGENTS.md` lo prevea) | `scripts/fix-esm-imports.mjs`, `packages/ui/package.json`, `packages/layouts/package.json`, pruebas | — |
| T-02 | P0 | `check:esm` real (workspace) y verificación de `.tgz` empaquetados | `scripts/check-esm.mjs`, `package.json` raíz | T-01 |
| T-03 | P0 | Changeset patch de `ui` y `layouts`; retirar `server.deps.inline` **después** de publicar; matriz de compatibilidad | `.changeset/*`, `apps/web/vitest.config.ts`, docs | T-01, T-02, autorización de publicación |
| T-04 | P1 | Grupo `identity` en el catálogo + expansión en el resolver + explicación en el plan | `tooling/module-catalog/src/{contract,catalog,resolve}.ts`, `tooling/cli/src/modules.ts` | — |
| T-05 | P1 | Validación generador↔esquema con errores por módulo (relación obligatoria sin modelo, nombres de clase/componente, relaciones del manifiesto) | `tooling/cli/src/generate.ts`, `tooling/cli/src/generation/{schema,validate-generated}.ts`, `tooling/module-catalog/src/catalog.test.ts` | T-04 |
| T-06 | P1 | Mensajes y códigos de salida del CLI: escritura vs post-escritura, módulos válidos, plantilla, nombres reservados, `--plan` con preset, composición mínima | `tooling/cli/src/index.ts`, `tooling/cli/src/generation/{paths,files}.ts`, pruebas | T-04, T-05 |
| T-07 | P1 | Tier 1: pruebas de matriz de composiciones en memoria (válidas e inválidas) | `tooling/cli/src/generate.test.ts` (o archivo nuevo) | T-04, T-05 |
| T-08 | P1 | Job CI `generated-app` (Linux + PostgreSQL, `.tgz` locales) y `check:esm` en `verify` | `.github/workflows/ci.yml`, `scripts/verify-generated-app.sh` | T-01, T-02, T-04, T-05 |
| T-09 | P2 | Workflow programado de composiciones (Tier 2/3) con Playwright y aislamiento multiempresa | `.github/workflows/compositions.yml`, script compartido | T-07, T-08 |
| T-10 | P2 | Documentación de CLI y ciclo de vida de aplicaciones generadas | `docs/development/{cli,generated-apps}.md`, `tooling/cli/README.md`, README | T-03, T-06 |
| T-11 | P2 | Documentación de composiciones y actualización de comandos/arquitectura/estado | `docs/development/commands.md`, `docs/architecture/module-contracts.md`, `AGENTS.md` | T-04, T-07, T-10 |
| T-12 | P2 | ADR 030 (ESM y publicación) y ADR 031 (identidad y cierre de modelos) | `docs/decisions/030-*.md`, `docs/decisions/031-*.md` | T-01, T-04 |
| T-13 | P3 | `config-tailwind`: decisión documentada + limpieza de `@source` del monorepo | `packages/config-tailwind/index.css`, docs | T-12 |
| T-14 | P3 | Decisión sobre distribución del CLI (publicarlo empaquetando plantilla/base, o mantener «desde el repositorio») | ADR, `tooling/cli/package.json`, docs | Autorización |
| T-15 | P3 | Endurecimiento menor de la escritura atómica (destino vacío, staging huérfano, ruta en el error) | `tooling/cli/src/generation/files.ts`, pruebas | T-06 |
| T-16 | P3 | Cierre de Fase 5: auditoría final con evidencias, cifras y pendientes | `docs/audits/phase-5-verification.md` | Todas |

## 8. Archivos y paquetes afectados

```text
scripts/                                  nuevos: fix-esm-imports.mjs, check-esm.mjs, verify-generated-app.sh
package.json                              check:esm
packages/ui/package.json                  build
packages/layouts/package.json             build
packages/ui/dist, packages/layouts/dist    artefactos normalizados (no versionados)
packages/config-tailwind/index.css         @source del monorepo (T-13)
packages/config-tailwind/package.json      versión si cambia el CSS publicado
apps/web/vitest.config.ts                  server.deps.inline (solo tras publicar 0.1.2)
tooling/module-catalog/src/                contract.ts, catalog.ts, resolve.ts, catalog.test.ts, manifests
tooling/cli/src/                           index.ts, modules.ts, generate.ts, generation/*.ts, tests
tooling/cli/README.md                      nuevo
tooling/templates/app/apps/web/globals.css solo si cambia el contrato de estilos
.changeset/                                patch de ui y layouts
.github/workflows/ci.yml                   check:esm + job generated-app
.github/workflows/compositions.yml         nuevo (programado)
e2e/                                       reutilización de Playwright para Tier 3
docs/development/{cli,generated-apps,commands,troubleshooting}.md
docs/architecture/module-contracts.md
docs/decisions/030-*.md, 031-*.md
docs/audits/phase-5-verification.md
README.md, AGENTS.md
```

No se tocan: `apps/api/src` (salvo que una prueba revele un defecto), el esquema Prisma, las
migraciones existentes, `packages/api-client` ni el contrato OpenAPI.

## 9. Dependencias entre tareas

```text
T-01 ──► T-02 ──► T-03 ──► T-10
  └──────────────► T-08 ◄── T-04 ──► T-05 ──► T-06 ──► T-15
                                  └── T-07 ──► T-09
T-04 ──► T-12 ──► T-13
T-06 ──► T-10 ──► T-11
Todas ──► T-16
```

Camino crítico: T-01 → T-02 → T-08 → T-09 → T-16. Publicar (T-03) puede ocurrir en paralelo y no
bloquea al resto, salvo la retirada de `server.deps.inline`.

## 10. Pruebas necesarias

**Unitarias (Vitest)**

- `fix-esm-imports`: reescribe solo relativos sin extensión; ignora desnudos, `.css`, `.json` y
  `node:`; idempotente; falla si el destino no existe.
- Resolver: el grupo `identity` se expande una vez, en orden determinista, con motivos, y no altera
  composiciones que ya lo incluyen.
- CLI: `--plan` conserva la selección pedida; mensajes de módulo inválido, plantilla inexistente,
  nombre reservado, composición sin migraciones; fallo de instalación distingue «escrito».
- Catálogo: cierre de modelos por módulo, nombres de clase/componente, relaciones `A → B`, versiones
  publicadas coherentes con los `package.json`.
- Matriz Tier 1: 6 composiciones válidas + 6 casos inválidos, con recuentos estables.

**Integración**

- Aplicación generada contra PostgreSQL real: migraciones, seed idempotente, aislamiento
  multiempresa (403/400 y 404 cruzados), idempotencia de inventario/ventas cuando aplique.
- `db:deploy` sobre base vacía y sobre base con datos, igual que en Fase 4.

**E2E (Playwright, Tier 3)**

- Login, navegación por los módulos de la composición, recarga con sesión, logout.
- Modo multi: selector con dos organizaciones, cambio de organización y rechazo de una organización
  sin membresía.

**CI**

- `verify` con `check:esm`; `generated-app` (Tier 2) en cada PR; `compositions.yml` programado.
- Negativo explícito: una composición inválida no debe producir archivos.

## 11. Criterios de aceptación

**Empaquetado (A)**

1. `import("@saint333/ui")` y `import("@saint333/layouts")` funcionan en Node 24 sin `inline`.
2. Los `.tgz` empaquetados instalan y se importan en un consumidor temporal.
3. `dist/**/*.d.ts` resuelve con `moduleResolution: node16`/`nodenext`.
4. La API pública no cambia: mismos exports y mismos `exports` de `package.json`.
5. Las aplicaciones generadas con 0.1.1 siguen funcionando sin cambios.

**CI/Linux (B)**

6. Un PR ejecuta install limpio con `--frozen-lockfile`, lint, typecheck, unitarias, integración,
   build, Storybook, `openapi:check` y `check:esm` en `ubuntu-latest`.
7. Una aplicación generada se instala desde artefactos locales, migra, siembra, compila y arranca en
   Linux, con `/health` y login correctos.
8. No hay dos pipelines que hagan lo mismo: el job programado reutiliza el script del job de PR.

**CLI (C)**

9. Toda selección válida del catálogo se puede generar; ninguna termina en un error de esquema.
10. Cuando algo falla, el mensaje identifica módulo, archivo o dependencia, y el código de salida es
    distinto si se escribió el proyecto.
11. `--plan`, `--preview`, `--validate-config` y `--list-modules` son coherentes entre sí.
12. Un fallo no deja proyecto parcial ni elimina un destino preexistente.

**Manifiestos (D)**

13. Añadir una relación obligatoria entre modelos sin la dependencia o el grupo correctos rompe una
    prueba con mensaje accionable.
14. Renombrar un controller/servicio/componente declarado rompe una prueba.
15. Las composiciones inválidas se rechazan antes de escribir.

**Matriz (E)**

16. Las seis composiciones de referencia pasan Tier 1 en cada PR; `core` se comprueba al menos en modo `single` (y en modo `multi` para aislamiento).
17. Al menos `core,products` y `core,inventory` pasan Tier 2; las combinaciones completas de referencia pasan Tier 3 en el programado.
18. El aislamiento multiempresa se verifica en al menos dos composiciones multi.

**Documentación y dependencias (F, G)**

19. Existen guías de CLI, aplicación generada, composiciones y errores frecuentes, enlazadas desde
    README y actualizadas.
20. `@saint333/config-tailwind` sigue en `dependencies` con el motivo escrito; el CSS publicado no
    contiene rutas del monorepo.

**Global**

21. `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` y `pnpm openapi:check` en verde.
22. Ningún cambio rompe aplicaciones generadas previamente (versiones fijas).

## 12. Riesgos y regresiones

| Riesgo | Probabilidad | Impacto | Mitigación |
|---|---|---|---|
| El reescritor de imports altera un especificador legítimo | Media | Alto | Solo relativos sin extensión; verificar destino; pruebas con casos reales; `check:esm` en CI |
| Consumidores con `moduleResolution: bundler` notan el cambio | Baja | Bajo | Los `.js` son válidos para bundlers; API intacta |
| Ventana de transición 0.1.1/0.1.2 | Media | Medio | Cambio coordinado: publicar → actualizar versiones → retirar inline; documentar |
| El grupo `identity` cambia los recuentos de módulos de apps ya generadas | Baja | Bajo | Solo afecta a nuevas generaciones; `platform.config.json` existentes no se tocan |
| CI más lento por instalar una app generada | Media | Bajo | Tier 2 con caché de pnpm, `timeout-minutes`, matriz solo programada |
| Sin credenciales del registry en PRs de forks | Alta | Medio | Job usa `.tgz` locales, no GitHub Packages |
| Deriva del generador respecto al monorepo | Media | Alto | Pruebas de integridad + Tier 1 por composición en cada PR |
| Playwright inestable en el job programado | Media | Bajo | Reintentos acotados, artefactos de traza, no bloquea PRs |
| Verificación real solo en Windows local | Alta | Medio | Todo lo nuevo se valida en `ubuntu-latest` antes de cerrar |
| Cambiar `@source` afecta estilos | Baja | Medio | Comparar CSS generado antes/después; Storybook y build de web |

No se introducen microservicios, plugins dinámicos, dependencias nuevas de runtime ni refactors
generales. Las únicas dependencias nuevas previstas son **ninguna**: los scripts son Node puro.

## 13. Decisiones que requieren autorización

1. **Publicar** `@saint333/ui@0.1.2` y `@saint333/layouts@0.1.2` (y el changeset asociado). Sin
   autorización, T-01/T-02 se quedan verificadas en local y T-03 no se ejecuta.
2. **ADR 030 y 031** (empaquetado y grupo de identidad).
3. **Distribución del CLI**: mantener «se ejecuta desde el repositorio» o publicarlo empaquetando
   plantilla y base. Afecta a la redacción de la guía y a `private`.
4. **CRUD de organizaciones**: se propone dejarlo fuera de Fase 5 y documentar la limitación (hoy la
   segunda organización se crea por SQL/seed).
5. **Workflow programado** de composiciones: coste de CI y notificaciones.

## 14. Definición de terminado de Fase 5

- [ ] ESM corregido y verificado con `import()` y con `.tgz`; cambiosets preparados; publicación
      realizada solo si se autoriza.
- [ ] Toda composición válida del catálogo genera una aplicación arrancable; ninguna falla por el
      esquema.
- [ ] Errores del CLI accionables (módulo, archivo o dependencia) y sin afirmaciones falsas.
- [ ] Validación de manifiestos que cubre modelos, relaciones, clases, componentes, permisos,
      navegación, migraciones y tenancy.
- [ ] Matriz de composiciones: Tier 1 en cada PR; Tier 2 en PR para `core,products`; Tier 3
      programado para las composiciones de referencia, con aislamiento multiempresa.
- [ ] CI en Linux verde con install limpio, lint, typecheck, tests, integración, build, Storybook,
      contrato OpenAPI, `check:esm` y aplicación generada.
- [ ] Documentación de distribución completa y coherente con el código, con la diferencia entre
      repositorio de plataforma y aplicación generada explícita.
- [ ] `config-tailwind` clasificado con justificación escrita y sin rutas del monorepo en el
      artefacto.
- [ ] Auditoría final de Fase 5 con evidencias, cifras y pendientes; sin regresiones en aplicaciones
      generadas con versiones anteriores.

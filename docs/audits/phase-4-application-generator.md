# Fase 4 — Generador de aplicaciones

Informe final del generador. Fecha: 2026-12-08. Sin commits ni push: los cambios están en el árbol
de trabajo pendientes de revisión.

Auditoría final independiente, con las aplicaciones generadas ejecutadas en navegador y los dos
defectos corregidos: `docs/audits/2026-12-auditoria-final-fase-4.md`.

## 1. Estado inicial

- El CLI copiaba `tooling/templates/app` (una librería mínima con `src/index.ts`) y escribía
  `platform.config.json`. La aplicación resultante no tenía backend, ni Prisma, ni migraciones, ni
  frontend: la selección de módulos era solo configuración.
- Los manifiestos de ADR 028 declaraban artefactos a nivel de archivo, pero nadie los consumía.
- No existía composición de `schema.prisma`, ni de migraciones, ni de `AppModule`, ni de navegación.
- No había protección contra destinos existentes, rutas inseguras ni proyectos parciales.

## 2. Decisiones

Registradas en **ADR 029** (`docs/decisions/029-generador-aplicaciones.md`):

1. Motor en `tooling/cli`; el catálogo declara, `base.ts` declara los artefactos compartidos.
2. Esquema Prisma compuesto desde el esquema real: se quitan relaciones inversas de modelos
   ausentes y se rechaza una clave foránea obligatoria incompleta.
3. Migraciones reales filtradas por sentencia, con bloques dollar-quoted atómicos, tipos enum por su
   nombre de PostgreSQL e índices/restricciones reconocidos por el prefijo de su tabla.
4. `quality.conditionalIntegrationTests` para pruebas transversales que dependen de varios módulos.
5. Escritura atómica en staging + `rename`; colisiones y rutas inseguras se rechazan antes de tocar
   el disco.
6. Plantilla full-stack independiente, sin `workspace:`, con versiones publicadas fijas.
7. `--out`, `--preview`, `--plan`, `--list-modules`, `--validate-config`.

## 3. Archivos

Creados:

```text
tooling/cli/src/generation/paths.ts            rutas seguras y errores de generación
tooling/cli/src/generation/files.ts            FileSet: colisiones y escritura atómica
tooling/cli/src/generation/schema.ts           composición de schema.prisma
tooling/cli/src/generation/migrations.ts       filtrado de migraciones por sentencia
tooling/cli/src/generation/seed.ts             filtrado de permisos del seed
tooling/cli/src/generation/app-module.ts       AppModule con la composición resuelta
tooling/cli/src/generation/web.ts              navegación, shell, layout y página de inicio
tooling/cli/src/generation/config-files.ts     package.json, .env.example, Docker, README
tooling/cli/src/generation/validate-generated.ts  validación estructural previa a escribir
tooling/cli/src/generation/{files,schema,migrations,seed,web}.test.ts
tooling/module-catalog/src/base.ts             artefactos compartidos y de plantilla
tooling/templates/app/{package.json,pnpm-workspace.yaml,tsconfig.base.json,.npmrc,.gitignore}
tooling/templates/app/apps/{api,web}/…         configuración de las dos apps del proyecto
docs/decisions/029-generador-aplicaciones.md
docs/audits/phase-4-application-generator.md
```

Modificados:

```text
tooling/cli/src/generate.ts                    pipeline completo de composición
tooling/cli/src/index.ts                       --out, --preview y mensajes de resultado
tooling/cli/src/modules.ts                     auth añadido a composiciones autenticadas
tooling/cli/src/generate.test.ts               pruebas de composición, determinismo y pruebas condicionales
tooling/module-catalog/src/contract.ts         conditionalIntegrationTests
tooling/module-catalog/src/manifests/*.ts      archivos backend/frontend, rutas, iconos y pruebas
tooling/module-catalog/src/catalog.test.ts     integridad de los nuevos artefactos
apps/web/vitest.config.ts                      inline de los paquetes publicados en Vitest
```

## 4. Pipeline

```text
selección → planModules (presets + dependencias + auth) → manifiestos
  → plantilla base
  → artefactos compartidos y configuración
  → schema.prisma compuesto + migraciones filtradas + migration_lock
  → seed con los permisos de la composición
  → AppModule con los módulos en orden
  → archivos de cada módulo (backend, frontend, rutas, tests, docs)
  → navegación, shell, layout y página de inicio
  → package.json de las apps, .env.example, docker-compose, README, platform.config.json
  → validación estructural en memoria
  → escritura atómica
```

La validación estructural comprueba archivos obligatorios, archivos declarados por cada módulo,
ausencia de archivos de módulos no seleccionados, registro en `AppModule`, coherencia del esquema
(modelos, tablas, relaciones), tablas creadas por las migraciones, navegación con página existente,
permisos del seed, `TENANCY_MODE`, `platform.config.json`, versiones publicadas y ausencia de
dependencias del monorepo.

## 5. Verificaciones ejecutadas

### Repositorio

| Comprobación | Resultado |
|---|---|
| `pnpm run typecheck` | 11/11 tareas correctas |
| `pnpm run lint` | 11/11 tareas correctas |
| `pnpm run test` | 10/10 tareas correctas |
| `pnpm --filter @saint333/module-catalog run test` | 5 archivos, 44 pruebas |
| `pnpm --filter @saint333/create-app run test` | 7 archivos, 63 pruebas |
| `pnpm run build` | 7/7 tareas correctas (ver nota sobre la caché de Turbopack) |

### Aplicación `tienda` — `core,products`, tenancy `single`

Generada fuera del monorepo (`--no-git --no-install`), instalada con `pnpm install`:

| Comprobación | Resultado |
|---|---|
| Archivos / modelos / tablas / migraciones | 144 / 13 / 13 / 3 |
| `pnpm install` | Correcto; Prisma Client 7.10.1 generado |
| `pnpm -r run typecheck` | API y web correctos |
| `pnpm -r run test` | API 12 suites y 66 pruebas; web 2 archivos y 3 pruebas |
| `pnpm -r run build` | API (`nest build`) y web (`next build`, 4 rutas) correctos |
| `db:deploy` contra PostgreSQL 17 | 3 migraciones aplicadas |
| `db:seed` | Administrador con rol `SUPER_ADMIN` |
| API arrancada | `GET /health` → 200 |
| Flujo autenticado | `POST /auth/login` → token; `GET /products` → 200 |

### Aplicación `almacen` — `core` + 9 módulos de negocio, tenancy `multi`

| Comprobación | Resultado |
|---|---|
| Archivos / modelos / tablas / migraciones | 250 / 21 / 21 / 8 |
| `pnpm install` | Correcto |
| `pnpm -r run typecheck` | API y web correctos |
| `pnpm -r run test` | API 18 suites y 110 pruebas; web 8 archivos y 17 pruebas |
| `pnpm -r run build` | API y web (10 rutas) correctos |
| `db:deploy` contra PostgreSQL 17 | 8 migraciones aplicadas |
| `db:seed` | Correcto |
| API arrancada | `GET /health` → 200; login; `GET /reports/overview` → 200 con `X-Organization-Id` |
| Prueba transversal | `organization-isolation.integration.spec.ts` presente (composición completa) |

### CLI

| Comando | Resultado |
|---|---|
| `--list-modules` | Presets y 19 módulos |
| `--plan --modules=inventory,sales` | 9 módulos, añadidos explicados, orden determinista |
| `--preview --modules=core` | 117 archivos, 11 modelos, 2 migraciones; no escribe |
| `--validate-config` | Válido e inválido comprobados en la fase anterior |
| Destino no vacío / nombre inválido / plantilla inexistente | Rechazados sin dejar proyecto parcial |

## 6. Defectos encontrados y corregidos durante la validación

1. **Prueba transversal con imports de módulos ausentes:** `organization-isolation.integration.spec.ts`
   se copiaba siempre y rompía el `tsc` de `core,products`. Se declaró condicional y se añadió
   cobertura de la inclusión y la omisión.
2. **`tsconfig.base.json` sin `module`/`moduleResolution`:** el `tsconfig` de web heredaba la
   configuración del monorepo, que en el proyecto generado no existía; `tsc` caía en
   `moduleResolution: classic` y fallaba. Se completó la base con `ESNext`/`Bundler`.
3. **`CREATE TYPE` descartado:** el filtro comparaba el nombre del enum de Prisma
   (`OrganizationMemberStatus`) con el tipo de PostgreSQL (`organization_member_status`). La
   migración multiempresa fallaba con `type ... does not exist`. Ahora se usa el nombre mapeado.
4. **Bloque `DO $$ ... $$` partido:** el separador de sentencias no entendía dollar-quoting y
   dejaba un bloque SQL inválido. Ahora se trata como una unidad atómica.
5. **`DROP INDEX` de tablas ausentes:** el nombre del índice no coincide con ninguna tabla, así que
   sobrevivía y fallaba con `index ... does not exist`. Se reconocen índices y restricciones por el
   prefijo de su tabla.
6. **Vitest externalizaba `@saint333/ui`:** el paquete publicado es ESM con imports relativos sin
   extensión y Node no los resuelve; las pruebas de la web generada fallaban al importar. Se añadió
   `server.deps.inline` para los paquetes publicados.
7. **`.npmrc` con token no expandible:** pnpm ignora credenciales de un `.npmrc` de proyecto. El
   archivo generado solo declara el registry y documenta la autenticación de usuario.

## 7. Resultados

- Una selección de módulos produce un proyecto independiente que instala, migra, arranca, compila y
  pasa sus pruebas sin depender del monorepo.
- El esquema y las migraciones salen del código real, no de una descripción paralela.
- Las composiciones parciales no arrastran archivos, permisos, tablas ni pruebas de módulos que no
  incluyen.
- Los errores de composición se acumulan y se muestran antes de escribir nada.

## 8. Limitaciones

- **Build de `apps/web` del monorepo (resuelto):** el fallo
  `TurbopackInternalError: Failed to write app endpoint /page` con un proceso hijo `0xc0000142` al
  procesar `packages/layouts/dist/styles.css` no era de código: era una entrada corrupta de la caché
  persistente de Turbopack en `apps/web/.next`, dejada por un fallo transitorio del proceso hijo de
  PostCSS en Windows. Se comprobó que el mismo CSS compila dentro de la app y que un CSS simple en
  la misma ruta del paquete también compila; tras `rm -rf apps/web/.next`, `pnpm run build` pasa
  7/7 tareas y sigue pasando en ejecuciones posteriores con caché. No se cambió configuración ni se
  desactivó Turbopack.
- **Filtrado de migraciones heurístico:** depende de que el SQL histórico nombre tablas, índices y
  tipos de forma reconocible. Una migración con SQL poco convencional debe revisarse al añadirla.
- **`.env` manual:** el proyecto generado necesita copiar `.env.example` a `.env` para tests y
  arranque, igual que el monorepo. El generador no escribe secretos.
- **Sin `pnpm dev` de las apps generadas:** se verificaron build, migraciones y API arrancada con
  `node dist/main.js`; la web generada no se abrió en navegador.
- **Sin E2E en los proyectos generados:** las pruebas E2E de la plataforma no se copian.
- **Sin publicación nueva:** los paquetes `@saint333/*` consumidos son los publicados en ADR 016
  (`ui@0.1.1`, `layouts@0.1.1`, `api-client@0.2.0`).

## 9. Riesgos pendientes

- **Deriva entre manifiesto y código:** mover un archivo rompe la generación (la validación lo
  detecta), pero renombrar un servicio no. Mitigación: revisar el manifiesto en el mismo cambio.
- **Migraciones nuevas:** cada migración añadida al repositorio debe probarse también en una
  composición parcial; el filtro puede necesitar una regla nueva.
- **Pruebas transversales futuras:** si una prueba nueva importa varios módulos, debe declararse en
  `conditionalIntegrationTests` o romperá composiciones parciales.
- **Paquetes publicados:** el inline de Vitest compensa que `@saint333/ui` se publique con imports
  sin extensión; conviene corregir el artefacto en una fase posterior y retirar el workaround.

## 10. Pendientes

- Verificar el build con Turbopack en CI/Linux; en Windows, si reaparece el panic `0xc0000142`,
  borrar `apps/web/.next` antes de investigar el código.
- Decidir si los proyectos generados incluyen E2E y un `.env` de desarrollo generado.
- Revisar la publicación de `@saint333/ui` para que su `dist` sea ESM resoluble por Node.

Quedo a la espera de autorización. No se ha hecho commit ni push, y no se ha avanzado a otra fase.

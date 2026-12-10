# Fase 6 — Ciclo de vida de aplicaciones generadas: diagnóstico

- **Fecha:** 2026-12-09
- **Rama:** `main` (HEAD `e6fa164`; árbol limpio en las comprobaciones ejecutadas)
- **Alcance:** estado real de la plataforma, auditoría de Fase 5 y capacidades de ciclo de vida
  existentes. **Este documento no implementa cambios.**
- **Plan asociado:** [`phase-6-lifecycle-plan.md`](./phase-6-lifecycle-plan.md)
- **Estado:** aprobado. Las decisiones de arquitectura están en ADR 033–036 (estado *Aceptado*).

## 1. Resumen ejecutivo

El generador de Fase 4 funciona: compone un proyecto independiente, escribe de forma atómica,
valida el resultado y está cubierto por CI en tres niveles. Lo que no existe es **memoria**: una vez
escrito el proyecto, la plataforma olvida qué archivos creó, con qué versión y con qué contenido.

Esa ausencia de línea base es el problema central de Fase 6. Sin ella no se puede distinguir el
código del desarrollador del código de la plataforma, y cualquier actualización sería una
sobrescritura con pasos adicionales. El resto de huecos (metadatos de procedencia, ownership,
escritor incremental, migraciones incrementales, diagnóstico) se derivan de él.

El diagnóstico encuentra además **una deriva concreta** (`PUBLISHED_VERSIONS` fija `ui`/`layouts` en
`0.1.1` mientras el registry sirve `0.1.2`) y confirma que los pendientes de Fase 5 están
sustancialmente resueltos salvo el E2E sobre aplicaciones generadas.

**Clasificación: plan listo para autorización**, con seis decisiones de producto pendientes
(§8 del plan).

## 2. Método y evidencia

### 2.1 Inspeccionado (lectura)

`AGENTS.md`, `DEVELOPER-PLATFORM-ARCHITECTURE.md`, `plan_maestro.md`, ADR 001–032,
`docs/audits/*` (incluidas `phase-5-final-closure.md`, `phase-5-verification.md` y
`2026-12-auditoria-final-fase-4.md`), `docs/development/generated-apps.md`,
`tooling/module-catalog/src/*` (`contract.ts`, `catalog.ts`, `resolve.ts`, `verify.ts`, `base.ts`,
`config.ts`, 19 manifiestos), `tooling/cli/src/*` (`index.ts`, `generate.ts`, `modules.ts`,
`generation/files.ts`, `generation/config-files.ts`, `generation/schema.ts`),
`tooling/templates/app/`, `packages/{ui,layouts,api-client}`, `.changeset/config.json`,
`.github/workflows/{ci,compositions}.yml`, `scripts/verify-generated-app.sh`.

### 2.2 Ejecutado (solo lectura)

| Comando | Resultado |
|---|---|
| `git status --short` / `git log --oneline` | Rama `main`, HEAD `e6fa164`, sin cambios locales |
| `npm view @saint333/ui version --json --registry=https://npm.pkg.github.com` | `0.1.2` |
| `npm view @saint333/layouts version --json --registry=https://npm.pkg.github.com` | `0.1.2` |
| `npm view @saint333/api-client version --json --registry=https://npm.pkg.github.com` | `0.2.0` |
| `npm view @saint333/ui@0.1.1` / `@0.1.2`, `layouts@0.1.1` / `@0.1.2`, `api-client@0.2.0` | Las cuatro consultas resuelven |
| `pnpm exec changeset status` | Código 0; sin bumps pendientes |
| Lectura de `apps/web/package.json` y `apps/api/package.json` | Dependencias y rangos (§5) |

### 2.3 No ejecutado

Tests, builds, generaciones, migraciones, instalaciones, publicaciones. No se creó ninguna rama ni
commit. Las afirmaciones sobre comportamiento en ejecución proceden de la documentación de cierre de
Fase 5 y de la lectura del código, no de una ejecución nueva.

## 3. Capacidades existentes

| Capacidad | Estado | Evidencia |
|---|---|---|
| Generación de proyecto independiente | Completa | `generate.ts`: backend NestJS, web Next.js, `schema.prisma`, migraciones filtradas, seed, `AppModule`, navegación, `.env.example`, Docker, README, `platform.config.json` |
| Composición declarativa por catálogo | Completa | `catalog.ts`, `resolve.ts`, `contract.ts`; 19 manifiestos; preset `core` |
| Validación de manifiestos | Completa | `verify.ts` (`verifyManifests`): modelos, FKs, relaciones, nombres de artefactos |
| Validación del proyecto generado | Completa | `validateGeneratedProject` compara el árbol contra la composición |
| Escritura segura de proyecto nuevo | Completa | `FileSet`: colisiones, rechazo de destino no vacío, publicación atómica |
| Previsualización sin escritura | Completa | `--plan`, `--preview`, `--validate-config` |
| Distribución de paquetes compartidos | Completa | `ui@0.1.2`, `layouts@0.1.2`, `api-client@0.2.0` en GitHub Packages |
| CI de composiciones | Completa | Tier 1 (matriz válida/inválida), Tier 2 `generated-app` con PostgreSQL 17, Tier 3 semanal |
| Versionado de paquetes publicados | Completa | Changesets con `privatePackages.version: true` |

## 4. Huecos del ciclo de vida

1. **Sin metadatos de procedencia.** `platform.config.json` guarda `name`, `template`, `modules` y
   `tenancyMode`. No guarda versión de plataforma, del generador, de los módulos, de los paquetes,
   versión del esquema de metadatos, hashes ni historial.
2. **Sin línea base.** El generador escribe contenido y no conserva qué escribió. Sin base no hay
   merge de tres vías.
3. **Sin ownership.** Ningún archivo se clasifica como gestionado, fusionable o del desarrollador.
4. **El CLI no puede modificar un proyecto existente.** `FileSet.commit` rechaza destinos no vacíos
   por diseño; no hay escritor incremental, staging, journal ni backup.
5. **Sin comandos de ciclo de vida.** Solo `create-saint333-app` con `--plan/--preview/--validate-config`.
6. **Los módulos no tienen semántica de release.** Todos los manifiestos declaran `version: 0.1.0`
   fija; no hay compatibilidad mínima, deprecaciones ni cambios incompatibles declarados.
7. **Sin vínculo módulo → migración en el tiempo.** Las migraciones se filtran por composición al
   generar; no existe "migración nueva de la versión N+1 del módulo".
8. **El ciclo de vida es manual por diseño documentado.** `docs/development/generated-apps.md`
   declara que el CLI no recompone proyectos existentes y recomienda generar aparte, comparar y
   copiar a mano.

## 5. Derivas detectadas

| # | Deriva | Evidencia | Impacto |
|---|---|---|---|
| D1 | `PUBLISHED_VERSIONS` fija `ui`/`layouts` en `0.1.1` | `tooling/cli/src/generation/config-files.ts` frente a registry y `package.json` (`0.1.2`) | Toda app generada hoy instala versiones anteriores a las publicadas |
| D2 | `apps/web/vitest.config.ts` conserva `server.deps.inline` y `base.ts` lo propaga a las apps generadas | Lectura de ambos archivos | Configuración heredada sin revisar |
| D3 | Las apps generadas no llevan `pnpm-lock.yaml`; `verify-generated-app.sh` instala con `--no-frozen-lockfile` | Lectura del script y de la plantilla | Resolución de dependencias no reproducible al generar |
| D4 | Dependencias con rango `^` en `apps/web` y `apps/api` | `react-hook-form`, `@tanstack/react-query`, `cookie-parser`, `pino`, `pino-http`, `@types/*` | Deriva silenciosa entre generación e instalación |

Las dependencias de framework están fijadas con versión exacta (`next`, `react`, `@nestjs/*`,
`prisma`, `typescript`), así que D4 se limita a las listadas.

## 6. Auditoría de Fase 5

| Pendiente declarado | Estado real | Evidencia |
|---|---|---|
| Empaquetado ESM de `ui`/`layouts` | **Resuelto** | ADR 030, `scripts/fix-esm-imports.mjs`, `check:esm` (workspace y `.tgz`) en CI |
| Verificación del build en CI/Linux | **Resuelto** | Job `generated-app` (Tier 2) con PostgreSQL 17 y `.tgz` locales; `compositions.yml` semanal |
| Publicación de `ui@0.1.2` y `layouts@0.1.2` | **Resuelto** | `npm view` devuelve `0.1.2` para ambos |
| Consumo real de paquetes publicados | **Parcial** | El generador inyecta versiones publicadas, pero con la deriva D1 |
| E2E sobre aplicaciones generadas | **Pendiente** | Playwright cubre la plataforma (2 pruebas); no hay E2E sobre una app generada |
| Referencias a versiones antiguas | **Pendiente** | D1 y D2 |
| Plantilla generada con manifiesto de procedencia | **Ausente** | `tooling/templates/app/` no lo contiene |

Fase 5 está sustancialmente cerrada. Lo que queda no es deuda sin resolver, sino el punto de partida
de Fase 6: D1 es un bug de una línea, D2 es limpieza, D3 y D4 son decisiones de reproducibilidad que
Fase 6 debe asumir explícitamente.

## 7. Problemas priorizados

| ID | Problema | Severidad | Por qué |
|---|---|---|---|
| P1 | Sin línea base ni hashes | **Crítico** | Sin esto no hay actualización segura |
| P2 | Sin metadatos de procedencia | **Crítico** | No se puede saber a qué se actualiza ni verificar compatibilidad |
| P3 | Sin escritor incremental | **Crítico** | Bloquea todo el ciclo de vida |
| P4 | Sin ownership de archivos | **Alto** | No se puede decidir qué se sobrescribe, qué se fusiona y qué se respeta |
| P5 | Sin migraciones incrementales por módulo | **Alto** | Un cambio de modelo no llega a las apps existentes |
| P6 | Sin detección de conflictos ni revisión previa | **Alto** | Riesgo directo de pérdida de personalizaciones |
| P7 | Sin recuperación (backup, journal, staging) | **Alto** | Una actualización interrumpida deja la app inconsistente |
| P8 | Módulos sin SemVer real ni compatibilidad declarada | **Medio** | Actualizaciones incompatibles pasarían desapercibidas |
| P9 | Sin comando de diagnóstico | **Medio** | El desarrollador no puede conocer el estado de su app |
| P10 | Sin lockfile en apps generadas | **Medio** | Reproducibilidad y auditoría de dependencias |
| P11 | CLI repo-local (ADR 032) | **Medio** | Actualizar a una versión exige el repositorio en ese tag |
| P12 | Sin E2E de ciclo de vida | **Medio** | Sin red de seguridad para el propio actualizador |
| P13 | Derivas D1/D2 | **Bajo** | Corrección trivial, contamina apps nuevas |
| P14 | Publicación del CLI como paquete | **Mejora futura** | Eliminaría P11; no es necesaria para Fase 6 |

## 8. Restricciones que condicionan el diseño

- **Monolito modular, catálogo declarativo y manifiestos** (ADR 002, 028): el actualizador debe
  consumir el catálogo, no mantener un segundo inventario.
- **El generador compone en memoria y escribe proyectos nuevos** (ADR 029): reutilizarlo como
  productor del árbol "nuevo" evita duplicar plantillas.
- **El CLI se distribuye desde el repositorio** (ADR 032): actualizar a una versión concreta exige
  materializar esa versión del repositorio, no el árbol de trabajo actual.
- **Una base de datos por aplicación** (ADR 003): las migraciones se aplican por app, nunca de forma
  centralizada.
- **Sin dependencias nuevas sin justificación** (AGENTS.md §2): el merge debe resolverse con
  herramientas ya presentes.
- **Las aplicaciones generadas son independientes en runtime**: ningún mecanismo de actualización
  puede introducir una dependencia de ejecución con la plataforma.

## 9. Conclusión

La plataforma sabe **crear** aplicaciones y no sabe **acompañarlas**. Fase 6 no requiere una
arquitectura nueva: requiere añadir procedencia (lock + línea base), un escritor incremental seguro y
un merge de tres vías que consuma el generador existente. El orden importa: sin metadatos y línea
base, cualquier actualización es una sobrescritura con pasos extra.

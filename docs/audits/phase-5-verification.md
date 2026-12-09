# Auditoría de cierre de Fase 5

- **Fecha:** 2026-12-08
- **Rama:** `feat/phase-5-hardening`
- **Plan:** [`phase-5-plan.md`](./phase-5-plan.md) (T-01 a T-16)
- **Alcance:** empaquetado ESM, composición de identidad, verificación de manifiestos, CLI, CI,
  documentación y escritura atómica.

## Resultado

Salvo la publicación del patch de `ui`/`layouts` y la primera ejecución de los workflows en GitHub,
todas las tareas del plan están implementadas y verificadas localmente. La fase **no se declara
publicada**: los paquetes 0.1.2 siguen sin subir al registry, por lo que las aplicaciones generadas
mantienen la transición de Vitest descrita en ADR 030.

## Tareas

| Tarea | Estado | Evidencia |
|---|---|---|
| T-01/T-02 · ESM en `dist` y verificación | Hecho | `scripts/fix-esm-imports.mjs`, `scripts/check-esm.mjs`, `check:esm`, `test:scripts`; 4 pruebas; workspace y `.tgz` OK |
| T-03 · Changeset patch | Hecho, sin publicar | `.changeset/esm-dist-imports.md`; API pública intacta |
| T-04 · Grupo `identity` | Hecho | `CompositionPlan.selection`, `COMPOSITION_GROUPS`; `users` resuelve 6 módulos; `sales` resuelve sin `core` |
| T-05 · Verificación de manifiestos | Hecho | `verifyManifests` integrado antes de componer; 5 pruebas sintéticas y catálogo real limpio; 4 desajustes reales corregidos (audit, files, organizations, inventory) |
| T-06 · CLI | Hecho | Código `1` sin escribir, `2` tras escribir con instalación fallida; nombre reservado; plantilla en `--validate-config`; mensaje con módulos válidos |
| T-07 · Matriz Tier 1 | Hecho | `generate.matrix.test.ts`: 6 composiciones válidas con recuentos exactos y 6 entradas inválidas |
| T-08/T-09 · CI | Hecho, sin ejecutar en GitHub | `ci.yml` (`check:esm`, negativo, job `generated-app` con `core,products` y `core,inventory`); `compositions.yml` semanal |
| T-10/T-11 · Documentación | Hecho | `docs/development/{cli,generated-apps,compositions}.md`, `tooling/cli/README.md`, README, comandos, contratos, arquitectura y AGENTS |
| T-12 · ADR | Hecho | ADR 030 (ESM), 031 (identidad y cierre), 032 (distribución del CLI) |
| T-13 · `config-tailwind` | Hecho | Sin rutas del monorepo; `apps/web/app/globals.css` declara su propio `@source`; build de web y Storybook OK |
| T-14 · Distribución del CLI | Decidido | ADR 032: desde el repositorio; paquete sigue `private` |
| T-15 · Escritura atómica | Hecho | Error con la ruta destino y limpieza del staging; pruebas existentes en verde |
| T-16 · Auditoría | Este documento | — |

## Verificaciones ejecutadas

| Comando | Resultado |
|---|---|
| `pnpm run lint` | 11/11 tareas correctas |
| `pnpm run typecheck` | 11/11 tareas correctas |
| `pnpm run test` | 10/10 tareas; Jest 122 pruebas (20 suites), `ui` 47, `api-client` 2, `web` 20 |
| `pnpm --filter @saint333/module-catalog test` | 51 pruebas en 6 archivos |
| `pnpm --filter @saint333/create-app test` | 78 pruebas en 8 archivos |
| `pnpm run test:scripts` | 4/4 |
| `pnpm run check:esm` | `ui`, `layouts`, `api-client` OK en workspace |
| `node scripts/check-esm.mjs --packed` | Los tres `.tgz` OK |
| `pnpm run build` | 7/7 tareas |
| `pnpm run openapi:check` | Contrato y tipos sincronizados |
| `pnpm run build:storybook` | Build estático correcto |
| `DATABASE_URL=... bash scripts/verify-generated-app.sh productos core,products` | Tier 2 real sobre PostgreSQL 17 efímero: generación, `.tgz` locales, instalación, migraciones, seed, typecheck, 13 suites de pruebas, build, API arrancada, `/health` 200, login 200 y `/organizations/{context,me}` 200 |

El Tier 2 se ejecutó con un contenedor `postgres:17` temporal en el puerto 5434 y se eliminó al
terminar. No se usó ninguna base de desarrollo ni credencial del proyecto.

## Comprobaciones funcionales del CLI

- `--plan --modules=users` muestra la selección pedida y añade `audit`, `organizations`,
  `permissions`, `users`, `roles`, `auth` con el motivo.
- `--plan --modules=Core` sale con código 1 y enumera presets y módulos válidos.
- `--validate-config` acepta `users` en `single` y rechaza una plantilla inexistente.
- Un nombre reservado (`con`) se rechaza antes de escribir.
- Una composición inválida no deja directorio (paso añadido a CI).

## Limitaciones y pendientes

1. **Publicación:** `ui@0.1.2` y `layouts@0.1.2` no se han publicado. Hasta entonces no se retira
   `server.deps.inline` de las apps generadas.
2. **CI:** los workflows están escritos y revisados, pero no se han ejecutado en GitHub desde este
   entorno. La primera ejecución es la validación real de Linux, PostgreSQL de servicio y los `.tgz`.
3. **Integración de aplicaciones generadas:** Tier 3 completo está configurado (`RUN_INTEGRATION=1`
   con base dedicada), pero localmente no se ejecutó por no haber `psql`; solo se probó Tier 2.
4. **E2E de aplicaciones generadas:** el workflow programado no levanta Playwright sobre la app
   generada; el E2E existente sigue siendo el del monorepo. Queda como trabajo posterior.
5. **Distribución del CLI:** sigue siendo repo-local (ADR 032); publicarlo exige empaquetar
   plantilla, catálogo, esquema, migraciones y código base.
6. **Recuentos de la matriz:** cualquier dependencia nueva en un manifiesto cambia los recuentos
   exactos y rompe Tier 1 de forma intencionada; hay que actualizar la tabla y este documento.

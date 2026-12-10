# Corrección de defectos críticos — Fase 6.1

- **Fecha:** 2026-12-10
- **Rama:** `feat/phase-6-lifecycle-plan` (sin commit, sin push, sin etiquetas compartidas)
- **Origen:** [`2026-12-validacion-final-fase-6.md`](2026-12-validacion-final-fase-6.md) — dictamen
  **NO APROBADA**
- **Alcance:** corregir los defectos F1–F11 sin rehacer la Fase 6, conservando doctor, outdated, diff,
  upgrade, ownership, merge de tres vías, backups, journal y restauración.
- **Restricciones respetadas:** sin commits, sin push, sin fusionar ramas, sin publicar paquetes ni
  crear releases. Solo bases de datos de prueba (`e2e_core`, `e2e_full` en PostgreSQL 17; ambas
  eliminadas al terminar). La etiqueta `platform-v0.0.0` usada para probar el ciclo se creó en local
  sobre una instantánea del árbol de trabajo y se borró al terminar; no se publicó.

## 1. Resumen

| Defecto | Estado | Evidencia principal |
|---|---|---|
| F1 — composición de migraciones | **CORREGIDO** | 11 migraciones `core` idénticas byte a byte tras añadir `products`; 15 aplicadas en PostgreSQL 17; `products.organization_id` existe; `prisma migrate diff` = 0 |
| F2 — cliente Prisma y permisos tras el upgrade | **CORREGIDO** | `upgrade` regenera Prisma y sincroniza permisos; typecheck y API en verde sin pasos manuales |
| F3 — artefactos derivados en lock/baseline | **CORREGIDO** | 0 rutas `prisma/generated` en el lock; el cliente sobrevive a dos upgrades |
| F4 — idempotencia del segundo upgrade | **CORREGIDO** | Segundo upgrade «al día»; hashes de todos los archivos sin cambios |
| F5 — migraciones destructivas | **CORREGIDO** (con limitación) | Migración con `DROP TABLE` → código `6`, mensaje con `pg_dump`/`pg_restore`, árbol sin tocar |
| F6 — merge respeta `user-owned` | **CORREGIDO** | `README.md` personalizado intacto tras varias actualizaciones |
| F7 — nombre del historial | **CORREGIDO** | Documentación y ADR unificados a `.platform/history.log` |
| F8 — comandos en documentación | **CORREGIDO** | `commands.md` y `generated-apps.md` con los flags y códigos reales |
| F9 — job de CI | **CORREGIDO** | Ejecutado en GitHub Actions: `upgrade-app` en verde (run 48475212626) |
| F10 — test CSRF estable | **CORREGIDO** | Usa `loadEnv().API_CORS_ORIGIN`, sin puerto fijo |
| F11 — conteo en salto major | **CORREGIDO** | Solo cuenta archivos cuando se escribieron; prueba unitaria |
| Defecto nuevo detectado en la validación | **CORREGIDO** | La línea base se recalculaba con el contenido local y el segundo upgrade sobrescribía cambios del desarrollador |

**Dictamen:** los tres defectos que rompían el escenario central (base desalineada, Prisma sin
regenerar, segundo upgrade destructivo) están corregidos y verificados con PostgreSQL 17 real, y el
ciclo completo se ejecuta en verde en GitHub Actions. La Fase 6 queda **APROBADA** con una salvedad
documentada: el camino autorizado de migraciones destructivas no se ha ensayado con una copia real de
la base (apartado 5).

## 2. Qué se corrigió y cómo

### F1 — El contenido de una migración es estático

`tooling/cli/src/generation/migrations.ts` deja de filtrar sentencias por composición. Cada migración
de origen se parte en una migración por módulo propietario:

- el propietario de una sentencia es el módulo de la tabla que **modifica directamente**
  (`ALTER TABLE`, `UPDATE`, `CREATE/DROP TABLE`, índice o restricción por prefijo de tabla);
- si no declara tabla propia, el módulo de la última tabla referenciada en el orden global;
- un origen de un solo módulo conserva su nombre; con varios, `<origen>_<NN>_<módulo>`, con el
  índice calculado sobre todas las partes (no solo las de la composición).

Esto sustituye la estrategia de «filtrar por composición con el mismo nombre», que era la causa de la
desalineación. Decisiones y alternativas en el ADR 037.

La primera ejecución real destapó un error de atribución: una clave foránea de `audit_logs` hacia
`organizations` caía en la parte de `organizations` (módulo posterior en el orden global) y se
ejecutaba antes de que existiera la columna. Se corrigió atribuyendo por la tabla modificada; la
migración `add_multi_tenancy` se partió en un bloque `DO` por tabla (misma semántica) para que el
divisor pueda atribuirlos.

`tooling/cli/src/lifecycle/diff.ts` añade la otra mitad de la garantía:

- una migración presente en la aplicación es **inmutable** (`keep-local`), nunca se reescribe ni se
  elimina;
- una migración del destino cuyas sentencias ya están en el historial local se descarta (comparación
  por sentencia, ignorando los bloques `DO` de verificación);
- el lock se reconstruye con las migraciones **reales** del proyecto.

### F2 — Prisma y permisos dentro del upgrade

`tooling/cli/src/lifecycle/upgrade.ts`, con `--migrate`:

1. `prisma migrate deploy`;
2. verificación de deriva con `prisma migrate diff --from-config-datasource --to-schema
   prisma/schema.prisma --exit-code` (los flags de Prisma 7; los de Prisma 6 fallaban y se detectó en
   la ejecución real);
3. `pnpm db:generate` si cambió el esquema o hay migraciones y existen `node_modules`;
4. `pnpm db:sync-permissions`.

`prisma/seed.ts` gana `--permissions-only`: solo upserts de permisos y de su asignación a
`SUPER_ADMIN`; no exige `SEED_ADMIN_PASSWORD`, no crea usuarios, no toca datos de negocio. Se expone
como `db:sync-permissions` en `apps/api/package.json` y en la plantilla raíz (los scripts se copian al
proyecto generado).

### F3/F4 — Artefactos derivados y línea base

`lock.ts` excluye de lock y baseline `apps/api/src/infrastructure/prisma/generated`, `*.tsbuildinfo`,
`apps/web/next-env.d.ts`, `.eslintcache`, `.turbo`, `.next`, `dist` y `node_modules`. `detect.ts` los
ignora al listar archivos del proyecto.

Durante la validación apareció un defecto adicional: `applyUpgrade` recalculaba la línea base con el
contenido **local**, de modo que una modificación del desarrollador pasaba a ser el ancestro del
merge y el upgrade siguiente la sobrescribía (reproducido con `pnpm-workspace.yaml`). Ahora la línea
base registra el contenido de la **plataforma** (destino) y solo usa el contenido local para archivos
que no existen en el destino. El upgrade se declara «al día» cuando no hay nada que aplicar y la
línea base ya es correcta, así que no reescribe el lock en cada pasada.

### F5 — Migraciones destructivas

`destructiveStatements` detecta `DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, `DELETE FROM` y cambios de
tipo de columna en las migraciones pendientes. Antes de escribir nada:

- sin `--backup=<archivo existente y no vacío>` ni `--allow-destructive` → código `6`, mensaje con el
  comando `pg_dump` sugerido y la instrucción de restauración;
- `--backup` inexistente o vacío → código `6`.

No se promete rollback de la base: los mensajes de fallo indican `pg_restore` sobre la copia indicada
y distinguen la copia de **archivos** (`.platform/backup/<marca>/`, que sí gestiona el CLI) de la copia
de la **base de datos** (que aporta el desarrollador).

### F6/F7/F8/F10/F11

- F6: `collectPlan` consulta el owner del lock; `user-owned` nunca se sobrescribe ni se borra.
- F7: ADR 033 y 035 y la documentación hablan de `.platform/history.log` (el nombre real) y describen
  el formato de línea que se escribe. ADR 035 corregía dos promesas inexistentes: el CLI no ejecuta
  `pg_dump` y el manifiesto no declara `expand`/`contract`.
- F8: `docs/development/commands.md` y `generated-apps.md` listan los flags, los códigos de salida y el
  flujo real; se eliminó la afirmación de que añadir un módulo no estaba soportado.
- F10: `csrf.guard.spec.ts` usa `loadEnv().API_CORS_ORIGIN`.
- F11: `formatUpgradeResult` solo cuenta archivos en resultados que escribieron.

### F9 — Job de CI

`.github/workflows/ci.yml`, job `upgrade-app`, ahora: construye catálogo y CLI; etiqueta con
`git tag -f` (sin colisión en reintentos); empaqueta los cinco paquetes como `.tgz`; genera `core`;
instala con `pnpm.overrides` locales; configura `.env`; aplica migraciones y seed; ejecuta `doctor` y
`diff`; añade `products` con `--migrate`; comprueba en PostgreSQL 17 que existe
`products.organization_id`, que hay 15 migraciones y que los permisos nuevos están; verifica que el
cliente Prisma sigue y no está en el lock; ejecuta typecheck, tests y build; arranca la API y comprueba
health, login y los listados `products`/`categories`; hace un segundo upgrade y compara hashes,
incluida una personalización de `README.md`.

## 3. Pruebas ejecutadas y resultados reales

### Monorepo

| Comprobación | Resultado |
|---|---|
| `pnpm lint` (Turborepo, 11 tareas) | Verde |
| `pnpm typecheck` (11 tareas) | Verde |
| `pnpm test` | Verde: api 122, create-app 145, module-catalog 51, ui 47, web 20, api-client 2 |
| `pnpm build` | Verde (7 tareas) |
| `pnpm check:esm` | Verde (workspace: ui, layouts, api-client) |
| `prisma validate` (`apps/api`) | Esquema válido |

### Aplicación generada real (`core` → `products`), PostgreSQL 17

Secuencia sobre una base de prueba nueva, con el build final del CLI:

1. Generación `core` (11 migraciones) e instalación con `.tgz` locales.
2. `pnpm db:deploy` → 11 migraciones aplicadas; `pnpm db:seed` → administrador creado.
3. `doctor`: metadatos OK, 0 migraciones pendientes; único archivo modificado, el
   `pnpm-workspace.yaml` con los overrides de la prueba.
4. `upgrade --module=products --migrate`:
   ```
   Actualizado a la plataforma 0.0.0.
     36 archivo(s) actualizados o añadidos.
     Cliente Prisma regenerado.
     Permisos de los módulos sincronizados.
     Migraciones aplicadas.
   ```
5. Base de datos: `_prisma_migrations` con **15** filas finalizadas; `products.organization_id`
   presente; `prisma migrate diff --exit-code` → **0** (sin deriva).
6. `pnpm typecheck` → verde; `pnpm test` → api 66/12 suites, web 3; `pnpm build` → verde.
7. API arrancada: `GET /health` 200; login 200 (token de 248 caracteres); `GET /products` y
   `GET /categories` 200 con el usuario `SUPER_ADMIN`.
8. Segundo `upgrade` → «Ya está al día»; comparación SHA-256 de todos los archivos del proyecto
   (excluyendo dependencias, builds y `.platform/`) **idéntica**; cliente Prisma con sus 7 entradas
   intacto; `grep prisma/generated platform.lock.json` → 0.
9. `doctor` final: metadatos OK, 0 ausentes, 0 nuevos, 0 pendientes.

En una pasada anterior del mismo escenario también se creó una categoría y un producto por HTTP
(`POST /categories` 201, `POST /products` 201, listado con el artículo) sobre la base migrada, lo que
confirma que las columnas y relaciones nuevas son utilizables, no solo que existen.

### Migraciones: composición estable

- Preview `core` → 11 migraciones `init_core_01..07`, `add_multi_tenancy_01..04`.
- Preview `core,products` → 15; las 11 de `core` **byte a byte idénticas** (el diff solo muestra las 4
  nuevas).
- Prueba unitaria `generate.test.ts`: «no cambia el contenido de las migraciones de core al añadir
  módulos».

### Escenarios negativos probados

| Escenario | Resultado |
|---|---|
| Migración destructiva sin copia | Código `6`, mensaje con `pg_dump`/`pg_restore`, **ningún archivo modificado** (hashes idénticos) |
| `--backup` con archivo inexistente | Código `6`, «la copia indicada no existe o está vacía» |
| Migración que deja el esquema desalineado | Detectado por el chequeo de deriva: `migration-failed`, la actualización **no** se declara correcta (reproducido de forma real con los flags antiguos de Prisma) |
| Archivo `user-owned` modificado | Se conserva literalmente (`README.md`); `doctor` lo reporta como modificación, no como problema |
| Archivo modificado por el desarrollador | `keep-local`, no se sobrescribe; la línea base guarda la versión de la plataforma (prueba unitaria nueva) |
| Archivo eliminado por el desarrollador | `keep-deleted`; no se vuelve a añadir (cubierto por `classifyMerge` + línea base) |
| Metadatos corruptos | `platform.lock.json` con JSON inválido → `doctor` lo reporta como problema |
| Salto de versión mayor | `incompatible`, sin escribir ni contar archivos (prueba unitaria) |
| Fallo de escritura a mitad | `rolled-back`, árbol restaurado (prueba unitaria) |
| Segundo upgrade | Sin cambios, sin borrados, sin conflictos |

### CI en GitHub Actions (run 48475212626)

Ejecución sobre `ubuntu-latest` con PostgreSQL 17 como servicio, instalando la aplicación desde los
`.tgz` locales:

```text
verify                                    success
generated-app (productos, core,products)  success
generated-app (inventario, core,inventory) success
e2e                                       success
upgrade-app                               success
```

Salida del job `upgrade-app`: `Metadatos OK`; `upgrade --module=products --migrate` → «36 archivo(s)
actualizados o añadidos», «Cliente Prisma regenerado», «Permisos de los módulos sincronizados»,
«Migraciones aplicadas»; 15 migraciones y `products.organization_id` comprobados con `psql`; cliente
Prisma presente y ausente del lock; typecheck, tests y build verdes; `health`, login y listados
`products`/`categories` en 200; segundo upgrade «Ya está al día» con hashes idénticos y la
personalización de `README.md` intacta.

La propia ejecución destapó dos fallos que no se veían en local y ya están corregidos en la rama:

- el workflow usaba `runner.temp` en el `env` del job, contexto no permitido, y GitHub lo rechazaba
  sin ejecutar ningún paso;
- los `.tgz` de `ui`, `layouts` y `api-client` se empaquetaban sin `dist`, porque su build ocurría en
  otro job (otro runner): la aplicación instalada no encontraba las declaraciones de tipos. El job
  compila ahora los tres paquetes y falla si falta `dist/index.d.ts`.

## 4. Archivos modificados

Código y pruebas:

- `tooling/cli/src/generation/migrations.ts` — divisor por módulo, atribución por tabla modificada,
  nombres estables.
- `tooling/cli/src/generation/migrations.test.ts` — 12 pruebas del divisor.
- `tooling/cli/src/generate.ts` — orden global, mapas tabla/enum → módulo, paso de la composición.
- `tooling/cli/src/generate.test.ts` — nombres nuevos y estabilidad de las migraciones de `core`.
- `tooling/cli/src/lifecycle/lock.ts` — `isDerivedPath` y exclusión de artefactos.
- `tooling/cli/src/lifecycle/detect.ts` — ignorar derivados al listar el proyecto.
- `tooling/cli/src/lifecycle/diff.ts` — migraciones inmutables, dedupe por cobertura, `user-owned`,
  `preservedMigrations`.
- `tooling/cli/src/lifecycle/upgrade.ts` — chequeo destructivo, outcomes nuevos, verificación de
  esquema, regeneración de Prisma, sincronización de permisos, línea base correcta, mensajes de
  recuperación, conteo F11.
- `tooling/cli/src/lifecycle/upgrade.test.ts` — 12 pruebas (incluye destructiva, línea base y F11).
- `tooling/cli/src/saint333.ts` — `--backup`, `--allow-destructive`, códigos `2`/`6`.
- `apps/api/prisma/seed.ts` — modo `--permissions-only`.
- `apps/api/package.json` — script `db:sync-permissions`.
- `apps/api/prisma/migrations/20261204120000_add_multi_tenancy/migration.sql` — un bloque `DO` por
  tabla (misma semántica), necesario para atribuir cada comprobación.
- `apps/api/src/modules/auth/infrastructure/csrf.guard.spec.ts` — origen desde la configuración.
- `tooling/templates/app/package.json` — script raíz `db:sync-permissions`.
- `.github/workflows/ci.yml` — job `upgrade-app` completo.

Documentación:

- `docs/decisions/037-migraciones-estaticas-y-actualizacion-segura.md` (nuevo).
- `docs/decisions/033-metadatos-ciclo-vida.md`, `035-migraciones-y-recuperacion.md` (comportamiento
  real).
- `docs/development/generated-apps.md`, `docs/development/commands.md`.
- `docs/audits/phase-6-lifecycle-plan.md` y nota de actualización en
  `docs/audits/2026-12-validacion-final-fase-6.md`.

## 5. Riesgos pendientes y limitaciones

1. **Camino autorizado de migración destructiva.** El bloqueo está probado en real y la autorización
   con copia válida en pruebas unitarias; no se ejecutó un `DROP TABLE` real con `--backup` para no
   destruir datos de la base de prueba. La restauración con `pg_restore` no se ha ensayado.
2. **Modificación de una migración ya aplicada en la plataforma.** `add_multi_tenancy` se editó para
   partir su bloque `DO` en uno por tabla. Es un cambio de forma, no de efecto, y `prisma migrate
   deploy` no verifica checksums; aun así es una excepción a la regla «no reescribir migraciones
   aplicadas» que debe quedar registrada. Las aplicaciones generadas antes de F6.1 no reciben esa
   migración con otro contenido: reciben nombres nuevos.
3. **Aplicaciones anteriores a la Fase 6.** Sin `platform.lock.json` no hay línea base: `upgrade` no
   puede compararlas y requieren adopción manual (sin cambios respecto a la Fase 6).
4. **`diff` sin `--module`.** Muestra como `keep-local` los archivos con cambios locales
   (`pnpm-workspace.yaml`, `README.md`); es informativo y no implica trabajo pendiente. El plan con
   módulos nuevos se obtiene con `upgrade --module=<id> --dry-run`.
5. **Prueba inestable observada una vez.** Una ejecución de `pnpm test` en la raíz falló con 4 pruebas
   del CLI y no se reprodujo en tres ejecuciones posteriores (posible colisión de directorios
   temporales entre archivos de prueba en paralelo). Queda como riesgo de flakiness, no como fallo
   abierto.
6. **`doctor` reporta como «modificados» los archivos tocados por el desarrollador.** Es el
   comportamiento esperado (integridad frente al lock), pero conviene no confundirlo con un problema:
   solo las entradas de `Problemas` cambian el código de salida.

## 6. Criterios de aprobación de la Fase 6

| Criterio | Estado |
|---|---|
| 1. No se reescriben migraciones aplicadas | **Cumplido** (inmutables en `collectPlan`; 11 de `core` idénticas) |
| 2. La aplicación funciona tras añadir un módulo | **Cumplido** (API 200 en products/categories) |
| 3. Prisma queda correctamente generado | **Cumplido** (regenerado por `upgrade`; typecheck y build) |
| 4. El segundo upgrade es idempotente | **Cumplido** (hashes idénticos, sin borrados) |
| 5. No se pierden archivos del cliente Prisma | **Cumplido** (7 entradas intactas; fuera del lock) |
| 6. Las personalizaciones permanecen intactas | **Cumplido** (README y `pnpm-workspace.yaml`) |
| 7. Migraciones destructivas protegidas o rechazadas | **Cumplido** (código `6` sin escribir) |
| 8. Pruebas reales de CI y E2E verdes | **Cumplido** (run 48475212626: `verify`, `generated-app` ×2, `e2e` y `upgrade-app` verdes) |

Los ocho criterios están cumplidos. La Fase 6 queda **APROBADA** en la PR #10, con las limitaciones del
apartado 5.

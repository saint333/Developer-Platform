# Cierre formal de la Fase 6 — Fase 6.2 (documentación y trazabilidad)

- **Fecha:** 2026-12-10
- **Rama:** `feat/phase-6-lifecycle-plan`
- **Commit de código auditado:** `f45b099` (sin cambios funcionales en esta tarea)
- **PR:** [#10](https://github.com/saint333/Developer-Platform/pull/10), fusionada
- **Alcance:** resolver exclusivamente las discrepancias documentales D1–D4 del cierre anterior,
  registrar la excepción de migración, documentar riesgos y aclarar el estado de la Fase 7.
- **Informe precedente:** [`2026-12-cierre-final-fase-6.md`](2026-12-cierre-final-fase-6.md)
  (revisión de solo lectura; dictamen «cerrada técnicamente, cierre formal pendiente»).

**Restricciones respetadas:** no se modificó código funcional, migraciones SQL, CI, dependencias,
lockfiles ni plantillas; no se crearon etiquetas, commits, push ni fusiones; no se inició ninguna fase
nueva. Las únicas modificaciones son documentación y este informe.

---

## 1. Estado Git

| Comprobación | Resultado |
|---|---|
| Rama actual | `feat/phase-6-lifecycle-plan` |
| `HEAD` | `f45b099` = `origin/feat/phase-6-lifecycle-plan` = `refs/pull/10/head` |
| PR #10 | `MERGED`; `headRefOid` `f45b099`; `mergeCommit` `45478ff` |
| `main` remoto | `45478ff`, con padres `e6fa164` y `f45b099` (`gh api`): **la rama está fusionada en `main`** |
| `main` local | `e6fa164`, anterior al merge: la referencia local está desactualizada, no hay divergencia de código |
| Etiquetas | Ninguna creada ni modificada |
| Commits / push | Ninguno |

**Cambios en el árbol:** 9 archivos de documentación modificados (+157 / −11) y 2 informes nuevos sin
versionar (`2026-12-cierre-final-fase-6.md`, este). Ningún archivo `.ts`, `.tsx`, `.sql`, `.json`,
`.yml`/`.yaml` ni `.prisma` aparece en el diff. `git status apps/api/prisma/migrations` está vacío.

---

## 2. Cambios documentales

| Archivo | Cambio | Motivo |
|---|---|---|
| `AGENTS.md` | Conteo del CLI 145/17; párrafo de Fase 6.2; nota de que no hay fase siguiente definida | D1 y estado real |
| `DEVELOPER-PLATFORM-ARCHITECTURE.md` | Fila de Fase 6 con ADR 017/029/033–037; nota en Fase 7; nueva sección «Ciclo de vida de las aplicaciones generadas»; ADR 033–037 en el índice | D3 y ambigüedad de Fase 7 |
| `docs/development/commands.md` | CLI 145/17; `module-catalog` 6/51 en la tabla general y en la sección del catálogo; fila `db:sync-permissions` | D1, D2 y comando existente sin documentar |
| `docs/development/cli.md` | Sección «Ciclo de vida (`saint333`)» con los cuatro comandos y los códigos de salida | `commands.md` remitía a `cli.md`, que no los describía |
| `docs/decisions/034-ownership-y-merge.md` | `user-owned` = solo `README.md`; `.env.example` es `mergeable`; clasificación por ruta en `ownership.ts` | D4 |
| `docs/decisions/035-migraciones-y-recuperacion.md` | §2 corregido (`migrate dev` frente a `migrate deploy`); §7 nuevo con la excepción de `add_multi_tenancy` | D4 y excepción |
| `docs/decisions/037-migraciones-estaticas-y-actualizacion-segura.md` | §2.1 con la excepción y su vínculo a ADR 035 §7 | Excepción |
| `docs/decisions/018-phase-7-validation.md` | Adenda de cierre: la fase sigue completada; un incremento nuevo necesita nombre, alcance y ADR | Ambigüedad de Fase 7 |
| `docs/development/generated-apps.md` | Advertencia para aplicaciones anteriores a Fase 6.1; sección «Riesgos conocidos» | Excepción y riesgos |

No se reescribieron los informes históricos: conservan los conteos de su fecha (`135/17`, `44/5`,
`51/6`, `78/8`) porque son evidencia de lo observado entonces. Los valores vigentes son únicos en la
documentación viva: **145 pruebas en 17 archivos** (CLI) y **51 pruebas en 6 archivos**
(`module-catalog`).

---

## 3. D1–D4 resueltos

| ID | Situación anterior | Corrección | Verificación |
|---|---|---|---|
| **D1** | `AGENTS.md` decía «8 archivos y 78 pruebas en el CLI»; `commands.md`, «135 pruebas en 17 archivos» | Ambos dicen **145 pruebas en 17 archivos** | `pnpm --filter @saint333/create-app test`: 145/145, 17 archivos |
| **D2** | `commands.md` decía 51/6 en la tabla general y 44/5 en la sección del catálogo | Ambas filas dicen **6 archivos, 51 pruebas**; `AGENTS.md` ya era coherente | `pnpm --filter @saint333/module-catalog test`: 51/51, 6 archivos |
| **D3** | El índice de ADR terminaba en 032; la fila de Fase 6 solo citaba ADR 017; no había descripción del lifecycle | ADR 033–037 en el índice; Fase 6 con generador y ciclo de vida; sección con `doctor`, `outdated`, `diff` y `upgrade`, ownership, migraciones inmutables, destructivas y recuperación | Revisión del documento y enlaces a los ADR existentes |
| **D4** | ADR 035 afirmaba que Prisma falla por checksum al editar una migración aplicada; ADR 034 listaba `.env.example` como `user-owned` | ADR 035 distingue `migrate dev` (detecta y pide reset) de `migrate deploy` (no revalida contenido); ADR 034 refleja `ownership.ts` (`README.md` único `user-owned`, `.env.example` `mergeable`) | Contraste con la documentación oficial de Prisma y con `tooling/cli/src/lifecycle/ownership.ts`, sin modificarlo |

También queda resuelta la discrepancia D5 del cierre anterior (la excepción de migración no
registrada), tratada en el apartado 4.

---

## 4. Excepción de migración registrada

Archivo afectado en Fase 6.1: `apps/api/prisma/migrations/20261204120000_add_multi_tenancy/migration.sql`.
En esta tarea **no se ha tocado**: el cambio ya estaba en el commit auditado.

| Punto | Registro |
|---|---|
| Qué se modificó | El bloque `DO` único que contaba filas sin `organization_id` de doce tablas se dividió en un bloque por tabla, con su `COUNT(*)` y su `RAISE EXCEPTION` |
| Por qué | El divisor de migraciones atribuye cada sentencia al módulo de la tabla que modifica (ADR 037 §1); un bloque con doce tablas no es atribuible |
| Naturaleza | Cambio de estructura y formato, **no de semántica**: mismas filas, mismas condiciones, mismo mensaje, sin cambio de esquema ni de datos |
| Aplicaciones afectadas | Las generadas antes de Fase 6.1 conservan el archivo anterior y los nombres antiguos; las posteriores reciben `<origen>_<NN>_<módulo>`. `upgrade` no reescribe migraciones locales |
| `migrate dev` vs `migrate deploy` | `deploy` no revalida el contenido registrado; `dev` detecta la divergencia y puede pedir reset |
| Qué deben hacer las apps anteriores | Aplicar con `prisma migrate deploy` (o `saint333 upgrade --migrate`), no editar la migración y esperar una versión nueva de la plataforma si necesitan el formato dividido |
| Alcance de la excepción | Única y documentada; **no autoriza** a modificar otras migraciones aplicadas |

Dónde queda registrado: ADR 035 §7, ADR 037 §2.1 y `docs/development/generated-apps.md`
(«Aplicaciones generadas antes de la Fase 6.1»).

---

## 5. Riesgos residuales

Ninguno se declara resuelto. Están en `docs/development/generated-apps.md` y en este informe:

| # | Riesgo | Estado |
|---|---|---|
| 1 | El rollback cubre los archivos del plan; lock, línea base, historial y `*.platform-new` se escriben después, fuera del bloque restaurado, y ese fallo puede salir con código `1` | Abierto, documentado; mitigación: repetir `doctor` y `upgrade` |
| 2 | La restauración real con `pg_dump`/`pg_restore` no se ha ensayado | Abierto; el bloqueo destructivo sí está probado |
| 3 | `diff.ts` (inmutabilidad de migraciones, `user-owned`, deduplicación) no tiene pruebas unitarias propias | Abierto; cobertura indirecta por `merge`/`upgrade` y CI `upgrade-app` |
| 4 | La prueba inestable original (4 pruebas del CLI, sin nombres registrados) no se identificó ni reprodujo | Abierto; 7 ejecuciones completas y CI en verde desde entonces |
| 5 | `diff.ts` usa un directorio temporal fijo (`tmpdir()/saint333-plan`) aunque hoy no escribe | Abierto como riesgo futuro; inocuo en el estado actual |

---

## 6. Pruebas y validaciones ejecutadas

| Comando | Resultado | Salida |
|---|---|---|
| `pnpm --filter @saint333/create-app test` | **145/145** en 17 archivos (4,72 s) | `0` |
| `pnpm --filter @saint333/module-catalog test` | **51/51** en 6 archivos (1,08 s) | `0` |
| `pnpm lint` | 11/11 tareas | `0` |
| `pnpm typecheck` | 11/11 tareas | `0` |
| `pnpm build` | 7/7 tareas (API, web, CLI, paquetes) | `0` |
| `pnpm check:esm` | `ui`, `layouts` y `api-client` correctos en workspace | `0` |

Nota sobre la caché de Turborepo: las tareas cuyas entradas no cambiaron se reproducen desde caché;
los cambios de esta tarea son documentación y no forman parte de esas entradas. `lint` y `typecheck`
de `create-app` y `api`, y el `build` de API, web y CLI, se ejecutaron en esta sesión.

**Verificación de alcance:** `git status` solo muestra los 9 documentos y los 2 informes; ningún
archivo de código, migración, CI, dependencia, lockfile o plantilla. `git diff --numstat` coincide con
la tabla del apartado 2.

---

## 7. Diferencias respecto a la auditoría anterior

| Punto | Cierre del 10/12 (solo lectura) | Ahora |
|---|---|---|
| Criterio «documentación coherente» | **No cumple del todo** (D1–D5) | **Cumple** con los valores verificados por ejecución |
| Excepción de migración | Detectada, sin registrar | Registrada en ADR 035 §7 y ADR 037 §2.1, con advertencia a apps anteriores |
| ADR 034 / `.env.example` | Promesa de `user-owned` que el código no cumple | Documentación alineada con `ownership.ts`, implementación intacta |
| Índice de ADR y Fase 6 | Incompletos | 033–037 indexados; Fase 6 describe el lifecycle |
| Fase 7 | Ambigüedad: aparece completada y se plantea como siguiente | Adenda en ADR 018 + nota en la arquitectura: sin renombrar ni reabrir; un incremento nuevo exige ADR |
| Comandos del lifecycle en `cli.md` | Ausentes pese a la remisión desde `commands.md` | Sección propia con los cuatro comandos y códigos |
| Riesgos residuales | En el informe, sin destino en documentación | Sección «Riesgos conocidos» en `generated-apps.md` |
| Código funcional | Sin cambios | Sin cambios |

---

## 8. Dictamen final

**La Fase 6 queda formalmente cerrada.** Los criterios funcionales ya estaban acreditados en la
auditoría de Fase 6.1 (CI `48476081235`: `verify`, `e2e`, `generated-app` ×2 y `upgrade-app` en
verde) y la documentación ya no contradice el comportamiento: conteos verificados por ejecución,
ADR 034/035 corregidos, índice completo, lifecycle descrito y excepción de migración registrada.

No hay pendientes documentales abiertos. Los cinco riesgos del apartado 5 siguen abiertos por
decisión explícita —no se ocultan ni se declaran resueltos— y no impiden el cierre: son limitaciones
conocidas del ciclo de vida, no contradicciones de la documentación.

No se inicia ninguna fase nueva. Cualquier trabajo posterior debe definirse con nombre y alcance
propios; reutilizar el nombre de la Fase 7 exige un ADR que justifique la reapertura, conforme a la
adenda de ADR 018.

---

## 9. Reproducción

```bash
git status --short
git rev-parse HEAD
gh api repos/saint333/Developer-Platform/commits/45478ff --jq '{sha: .sha, parents: [.parents[].sha]}'
pnpm --filter @saint333/create-app test
pnpm --filter @saint333/module-catalog test
pnpm lint
pnpm typecheck
pnpm build
pnpm check:esm
```

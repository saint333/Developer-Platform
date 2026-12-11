# Auditoría final de cierre — Fase 6 (ciclo de vida de aplicaciones generadas)

- **Fecha:** 2026-12-10
- **Rama revisada:** `feat/phase-6-lifecycle-plan`
- **Commit auditado:** `f45b099` («docs: registrar la ejecución verde del ciclo de vida en CI»)
- **Base:** `main` = `45478ff` (merge commit de la PR #10); base de la PR = `e6fa164`
- **PR:** [#10](https://github.com/saint333/Developer-Platform/pull/10) — `MERGED` el 2026-12-10T05:05:54Z
- **Alcance:** verificación de cierre, sin funcionalidad nueva y sin iniciar una fase nueva.
- **Referencias:** `docs/audits/2026-12-correcciones-fase-6-1.md` (dictamen APROBADA),
  `docs/audits/2026-12-validacion-final-fase-6.md` (dictamen original NO APROBADA),
  ADR 033–037, `docs/development/generated-apps.md`, `docs/development/commands.md`.

**Restricciones respetadas:** no se hicieron commits, push, merge, etiquetas ni publicaciones; no se
modificó código, migraciones ni configuración. El único archivo añadido por esta revisión es este
informe. Las pruebas ejecutadas usan directorios temporales y ninguna base de datos real; no se
ejecutó ninguna migración destructiva.

---

## 1. Estado Git y correspondencia con la PR

| Comprobación | Evidencia | Resultado |
|---|---|---|
| Rama actual | `git branch --show-current` → `feat/phase-6-lifecycle-plan` | Correcto |
| Working tree | `git status --short` sin entradas | Limpio (solo este informe, no versionado al terminar) |
| Sincronía con el remoto de la rama | `HEAD` = `origin/feat/phase-6-lifecycle-plan` = `f45b099` | Correcto |
| PR #10 corresponde al código auditado | `refs/pull/10/head` = `f45b099` = `HEAD` | **Confirmado** |
| PR fusionada | `state: MERGED`, `mergeCommit: 45478ff`; `git ls-remote origin main` = `45478ff` | **Confirmado** |
| Referencia local de `main` | `main` y `origin/main` apuntan a `e6fa164` (estado previo al merge, sin `fetch`) | Esperado, no es divergencia de código |
| Etiquetas | No se creó ni modificó ninguna etiqueta | Correcto |
| Cambios desde la base | 52 archivos, +5861 / −116 | Ver clasificación siguiente |

### 1.1 Clasificación de los 52 archivos

| Grupo | Archivos | ¿Pertenece a Fase 6? |
|---|---|---|
| Código del ciclo de vida | `tooling/cli/src/lifecycle/*` (14 módulos + 12 pruebas), `saint333.ts` | Sí (ADR 033–037) |
| Generador | `generate.ts`, `generate.test.ts`, `generation/{migrations,files,config-files,validate-generated}*`, `index.ts` | Sí (F6.1: migraciones estáticas y metadatos) |
| Catálogo y plantilla | `module-catalog/src/base.ts` (`platform.lock.json`), `templates/app/package.json` y `cli/package.json` (`saint333`, `zod`) | Sí (soporte del lifecycle) |
| API del monorepo | `apps/api/package.json` (`db:sync-permissions`), `apps/api/prisma/seed.ts` (`--permissions-only`), `csrf.guard.spec.ts` (F10) | Sí (F6.1) |
| Migración | `apps/api/prisma/migrations/20261204120000_add_multi_tenancy/migration.sql` | **Sí, pero con la salvedad del apartado 4.1** |
| CI | `.github/workflows/ci.yml` (job `upgrade-app`) | Sí (F9) |
| Documentación | AGENTS.md, `docs/decisions/033–037`, `docs/development/{commands,generated-apps}.md`, cinco informes en `docs/audits/` | Sí |
| Lockfile | `pnpm-lock.yaml` (alta de `zod` y su marca de deprecación de `glob`) | Sí, consecuencia de `cli/package.json` |

No se detectan cambios funcionales ajenos a Fase 6. El único punto discutible es la migración
editada, tratada en el apartado 4.1.

---

## 2. Coherencia documental

Se contrastaron `AGENTS.md`, `DEVELOPER-PLATFORM-ARCHITECTURE.md`, `plan_maestro.md`, ADR 033–037,
`generated-apps.md`, `commands.md`, `cli.md` y los informes de Fase 6/6.1. Los comandos y códigos de
salida documentados existen y coinciden con `saint333.ts` y los `package.json` reales. Se encontraron
cinco discrepancias, todas de documentación:

| ID | Discrepancia | Evidencia | Impacto |
|---|---|---|---|
| **D1** | Los conteos de pruebas del CLI están obsoletos | `AGENTS.md` (estado actual) dice «8 archivos y 78 pruebas en el CLI»; `commands.md` dice «135 pruebas en 17 archivos». La ejecución real da **145 pruebas en 17 archivos** | Un lector no puede usar los conteos como criterio |
| **D2** | `commands.md` se contradice sobre `module-catalog` | Tabla general: «51 pruebas en 6 archivos»; sección «Catálogo de módulos»: «5 archivos, 44 pruebas» | Contradicción interna en el mismo documento |
| **D3** | El índice de ADR está incompleto y la tabla de fases no refleja el lifecycle | `DEVELOPER-PLATFORM-ARCHITECTURE.md` §9 termina en el ADR 032; faltan 033–037. La fila de Fase 6 (§7) menciona solo ADR 017 | La decisión de cierre no aparece en el documento de arquitectura |
| **D4** | ADR 035 afirma algo incorrecto sobre Prisma | §2 «Deriva local»: «si editó una migración aplicada, Prisma falla por checksum». La documentación oficial de Prisma indica que `migrate deploy` no revalida el contenido; es `migrate dev` el que detecta la edición y pide reset. ADR 037 y el informe F6.1 dicen lo contrario y son los correctos | Puede inducir a creer que un `upgrade --migrate` detectará una migración editada |
| **D5** | ADR 034 declara `.env.example` como `user-owned`; el código no | `ownership.ts`: `USER_OWNED_FILES = {"README.md"}` y el comentario explica que `.env.example` es `mergeable`. `generated-apps.md` dice correctamente «`user-owned`: `README.md`» | Se promete una protección que solo aplica a `README.md` |

Además:

- **Estado de Fase 7.** `AGENTS.md` y la tabla de fases declaran FASE 7 **completada** (ADR 018: dos
  aplicaciones de validación). La petición de cierre la trata como no iniciada. No es un error de
  código, pero sí una ambigüedad que hay que resolver antes de «comenzar Fase 7»: o se reabre con un
  ADR nuevo, o se nombra de otra forma al siguiente incremento.
- Los informes históricos conservan dictámenes anteriores (NO APROBADA en
  `2026-12-validacion-final-fase-6.md`) y están enlazados desde el informe de correcciones, que es el
  vigente. Se consideran registro, no contradicción.
- Los commits citados por los informes (`9c0af21`, `a2d1b66`, `b09a18c`, `bfbb82e`, `a92e3bb`,
  `7cb4078`, `19ef555`, `e456216`) existen en el repositorio: la trazabilidad se conserva.

---

## 3. Seguridad del ciclo de vida

Revisión de código más las pruebas automatizadas y el job de CI. No se ejecutaron migraciones
destructivas ni operaciones contra bases reales.

| # | Garantía | Mecanismo comprobado | Evidencia | Resultado |
|---|---|---|---|---|
| 1 | Migraciones inmutables | `collectPlan` clasifica toda migración presente como `keep-local`; descarta migraciones del destino cuyas sentencias ya cubre el historial local | `diff.ts` (rama `MIGRATION_PATH`), `generate.test.ts` «no cambia el contenido de las migraciones de core al añadir módulos (F1)», informe F6.1 (11 migraciones `core` idénticas byte a byte) | **Cumple en generación y actualización**, con la excepción histórica del apartado 4.1 |
| 2 | Archivos `user-owned` protegidos | `classifyOwner` + rama `user-owned` de `collectPlan` (nunca escribe ni borra) | `ownership.test.ts`, `lock.test.ts` (owner registrado), job `upgrade-app` (personalización de `README.md` intacta tras dos upgrades) | **Cumple** (solo `README.md`; ver D5) |
| 3 | Cambios y borrados del desarrollador | 10 casos de la tabla de decisión; `keep-local` y `keep-deleted`; el plan solo escribe `apply` y borra `delete` | `merge.test.ts` (10 pruebas), `upgrade.test.ts` «guarda como ancestro la versión de la plataforma», CI con hashes idénticos | **Cumple** |
| 4 | Artefactos derivados fuera del lock | `isDerivedPath` (`prisma/generated`, `*.tsbuildinfo`, `next-env.d.ts`, `.eslintcache`, `.turbo`) y directorios ignorados en `listProjectFiles` | `lock.test.ts`, `detect.test.ts` «excluye dependencias, artefactos y secretos locales», CI comprueba que el cliente Prisma sobrevive y no figura en el lock | **Cumple** |
| 5 | Idempotencia del segundo `upgrade` | Sin cambios, conflictos ni migraciones pendientes y línea base correcta → `up-to-date` sin reescribir | `upgrade.test.ts` «no hace nada si no hay cambios»; CI: paso «Segundo upgrade idempotente» en verde; informe F6.1 con hashes idénticos | **Cumple** (verificado en CI real) |
| 6 | Migraciones destructivas protegidas | `DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, `DELETE FROM` y cambio de tipo se detectan antes de escribir; sin `--backup` válido ni `--allow-destructive` → código `6` | `upgrade.test.ts` «bloquea…» y «acepta… con copia»; auditoría F6.1 con árbol sin tocar | **Cumple en la detección**; el camino autorizado con `pg_restore` real sigue sin ensayar |
| 7 | Copias y recuperación ante fallos | Copia de cada archivo a `.platform/backup/<marca>/`, journal y restauración en el `catch` | `upgrade.test.ts` «restaura el árbol si la escritura falla a mitad» | **Parcial**: el rollback cubre solo altas y bajas; ver 4.2 |
| 8 | Sincronización de permisos no destructiva | `seed.ts --permissions-only`: solo `upsert` de permisos y de su asignación a `SUPER_ADMIN`; sin usuarios ni datos de negocio | `apps/api/prisma/seed.ts`, script `db:sync-permissions` en la app y en la plantilla, ADR 037 §4, CI | **Cumple** |

Complementos verificados: el lock es determinista y rechaza hashes, owners y `schemaVersion`
inválidos (`lock.test.ts` 11 pruebas); `--dry-run`/`--check` no escriben (`saint333.ts`);
`schema.prisma` se compara con la base tras migrar y el fallo no se declara éxito.

---

## 4. Hallazgos que matizan el cierre

### 4.1 Se reescribió una migración ya aplicada (excepción no registrada en los ADR)

`20261204120000_add_multi_tenancy/migration.sql` cambia en esta rama: el bloque `DO` único que
sumaba las filas sin organización de doce tablas se divide en un bloque por tabla, cada uno con su
`RAISE EXCEPTION`. El efecto es el mismo (es un cambio de forma, no de semántica), pero el contenido
del archivo es distinto del que se aplicó.

- Contradice ADR 035 §1 («nunca modifica ni borra una migración ya publicada») y el criterio
  «migraciones inmutables» que esta misma fase exige.
- El informe F6.1 §5.2 lo reconoce como excepción y explica que las aplicaciones anteriores reciben
  nombres nuevos, pero **ni ADR 035 ni ADR 037 la registran**, y `AGENTS.md` no la menciona.
- Consecuencia real: en el monorepo y en cualquier aplicación generada antes de F6.1 que conserve el
  archivo antiguo, `prisma migrate deploy` no falla (no revalida contenido), pero `pnpm db:migrate`
  (`migrate dev`) puede pedir un reset por conflicto de historial. La documentación oficial de
  Prisma lo confirma.
- Mitigación existente: `collectPlan` no reescribe migraciones locales y deduplica por sentencia, así
  que el flujo de `upgrade` no reproduce el defecto original.

No requiere cambio de código para cerrar, pero sí una nota en ADR 035/037 y una advertencia en
`generated-apps.md` para aplicaciones anteriores a F6.1.

### 4.2 La restauración no cubre las escrituras posteriores al merge

En `applyUpgrade`, el `try/catch` con journal y restauración envuelve solo la escritura de archivos
`apply` y el borrado de `delete`. Después, fuera de ese bloque, se escriben los `*.platform-new`, el
lock, la línea base y `.platform/history.log`. Si una de esas escrituras falla (disco lleno, permisos,
antivirus), el árbol queda con los archivos nuevos aplicados y los metadatos desactualizados; además
la excepción sale de `applyUpgrade` y `saint333` la traduce a código `1` («uso o metadatos
inválidos»), que no describe el problema.

Es un riesgo de baja probabilidad y no afecta al escenario auditado, pero conviene registrarlo: la
garantía «el árbol queda en el estado inicial o en el final» es cierta para el contenido del
proyecto, no para los metadatos.

### 4.3 Cobertura de pruebas desequilibrada

`diff.ts` —donde vive la lógica de inmutabilidad de migraciones, deduplicación por sentencia y
protección `user-owned`— **no tiene archivo de pruebas propio**, y `outdated.ts` tampoco. Su
cobertura es indirecta: `generate.test.ts` (contenido estático), `merge.test.ts` (tabla de decisión) y
el job `upgrade-app` de CI. Un cambio futuro en `collectPlan` podría romper la protección sin que una
prueba unitaria falle; el E2E de CI lo detectaría, pero más tarde y con menos diagnóstico.

### 4.4 Trampa latente en un path temporal fijo

`diff.ts` pasa `targetDir: join(tmpdir(), "saint333-plan")` a `planProjectTree`, que compone en
memoria y no escribe (la escritura ocurre en `FileSet.commit`, llamada desde la función de
generación). Hoy es inocuo, pero si esa composición llegara a escribir, dos `diff` en paralelo
colisionarían en el mismo directorio. Es un `targetDir` que no se usa y debería desaparecer.

---

## 5. Estabilidad de las pruebas

### 5.1 Qué dice el registro

El informe F6.1 §5.5 afirma: «una ejecución de `pnpm test` en la raíz falló con 4 pruebas del CLI y
no se reprodujo en tres ejecuciones posteriores (posible colisión de directorios temporales entre
archivos de prueba en paralelo)». **El registro no identifica cuáles eran esas cuatro pruebas**, por
lo que no es posible reproducirlas por nombre.

Se revisaron además las ejecuciones rojas de CI de la PR: `48474396945` y `48473552620` fallaron por
el empaquetado de `ui`/`layouts`/`api-client` sin `dist` (log `TS2307: Cannot find module
'@saint333/ui'`), corregido en el commit siguiente. No hay ningún job de CI con cuatro pruebas
inestables.

### 5.2 Investigación de la causa

| Hipótesis | Comprobación | Resultado |
|---|---|---|
| Colisión de directorios temporales | Todos los fixtures usan `mkdtempSync(join(tmpdir(), "saint333-*"))`, que crea un directorio único por invocación | Descartada para las pruebas con fixtures |
| Directorio fijo compartido | Única ruta fija: `join(tmpdir(), "saint333-plan")` en `diff.ts`; `planProjectTree` no escribe | Sin colisión actual; trampa latente (4.4) |
| Paralelismo entre archivos de prueba | Ejecución con `--maxWorkers=8` y con `--no-file-parallelism` | Sin diferencias: 145/145 en ambos casos |
| Git/tar bajo carga | `target.test.ts` es el más lento (2,4–3,0 s) y crea repositorios y etiquetas propios | Verde en todas las ejecuciones |

### 5.3 Ejecuciones reales de esta revisión

| Ejecución | Comando | Resultado |
|---|---|---|
| Suite completa, paralela por defecto | `pnpm --filter @saint333/create-app test` | **145/145** en 17 archivos (4,22 s) |
| Subconjunto afectado, 6 archivos en paralelo | `vitest run detect doctor target upgrade generate migrations --maxWorkers=6` | **59/59** (3,50 s) |
| Suite completa aislada | `vitest run --no-file-parallelism` | **145/145** (8,90 s) |
| Suite completa ×5, `--maxWorkers=8` | bucle de 5 ejecuciones | **145/145 en las cinco** (4,0–4,3 s cada una) |

En total, siete ejecuciones completas y una parcial, sin un solo fallo. La ejecución del 2026-12-10
en GitHub Actions sobre el commit auditado (`48476081235`) también está en verde: `verify`, `e2e`,
`generated-app` ×2 y `upgrade-app`; `publish` se omite correctamente en PR.

**Conclusión:** no hay evidencia de colisión de directorios ni de un problema de paralelismo. La
inestabilidad no es reproducible y no puede atribuirse a un caso concreto porque el registro no
guardó los nombres ni la salida. Se mantiene como riesgo residual de baja probabilidad, con dos
acciones recomendadas: conservar el log completo cuando vuelva a aparecer y anotar los tests con
`test.fails`/reintentos solo si se identifica el caso (no se ha hecho, para no debilitar la suite).

---

## 6. Criterios de cierre

| Criterio | Evidencia | Resultado | Riesgo residual |
|---|---|---|---|
| 1. No se reescriben migraciones aplicadas | `collectPlan` (`keep-local`), 11 migraciones `core` idénticas (informe F6.1), `generate.test.ts` | **Cumple en el flujo del CLI** | La propia F6.1 editó `add_multi_tenancy` (4.1); `migrate dev` puede pedir reset en apps antiguas |
| 2. La aplicación funciona tras añadir un módulo | CI `upgrade-app`: migraciones 15, `products.organization_id`, typecheck/tests/build, `GET /products` y `/categories` 200 | **Cumple** (CI real, run `48476081235`) | Depende del entorno del cliente y de sus datos |
| 3. Prisma queda correctamente generado | `upgrade --migrate` ejecuta `db:generate`; CI comprueba el cliente tras el upgrade | **Cumple** | Si no hay `node_modules`, solo avisa (documentado) |
| 4. El segundo upgrade es idempotente | Paso «Segundo upgrade idempotente» en CI; hashes idénticos; `upgrade.test.ts` | **Cumple** | Fallo de escritura de metadatos no se revierte (4.2) |
| 5. No se pierden archivos del cliente Prisma | `isDerivedPath`, lock sin `prisma/generated`, CI comprueba su presencia | **Cumple** | Ninguno conocido |
| 6. Las personalizaciones permanecen intactas | 10 casos de merge, `user-owned`, CI con `README.md` personalizado, 8/8 hashes en la auditoría independiente | **Cumple** | `.env.example` no es `user-owned` pese a ADR 034 (D5) |
| 7. Migraciones destructivas protegidas o rechazadas | Código `6` antes de escribir; pruebas unitarias; árbol sin tocar | **Cumple en detección y bloqueo** | No se ensayó `--backup` + `pg_restore` real |
| 8. Pruebas reales de CI y E2E verdes | Run `48476081235` (HEAD de la PR): todos los jobs en verde | **Cumple** | El E2E no cubre el `pg_restore` ni un DROP real |
| 9. Estado Git y PR coherentes | `HEAD` = `refs/pull/10/head` = `f45b099`; `main` = `45478ff`; árbol limpio; sin etiquetas | **Cumple** | `main` local sin actualizar (no se hizo `fetch`) |
| 10. Documentación coherente y sin comandos inexistentes | Comandos y códigos verificados contra el código; cinco discrepancias D1–D5 | **No cumple del todo** | Un lector puede seguir un conteo o una promesa incorrectos |
| 11. Estabilidad de pruebas | 7 ejecuciones completas + 1 parcial en verde; CI en verde | **Cumple en lo reproducible** | Las 4 pruebas del registro no están identificadas |

---

## 7. Riesgos residuales (ordenados)

1. **Excepción de migración no registrada** (4.1). Afecta a la regla «inmutable»; requiere nota en
   ADR 035/037 y advertencia para aplicaciones anteriores a F6.1.
2. **Documentación desalineada** (D1–D5), incluido el índice de ADR incompleto y la afirmación
   incorrecta sobre checksums de Prisma.
3. **Restauración parcial** (4.2): las escrituras de lock, línea base e historial quedan fuera del
   rollback y el código de salida de ese fallo es engañoso.
4. **Cobertura de `diff.ts`** (4.3): la lógica más delicada de la fase no tiene pruebas unitarias
   propias.
5. **Camino destructivo autorizado sin ensayar**: el bloqueo está probado; la restauración real con
   `pg_restore` no.
6. **Inestabilidad no identificada** (§5): sin nombre de prueba ni log, no se puede cerrar el caso.
7. **Ambigüedad de Fase 7**: el repositorio la declara completada (ADR 018) mientras se plantea como
   siguiente paso.

---

## 8. Decisión final

**Fase 6 queda cerrada en su alcance técnico y funcional, con observaciones documentales.**

- Los ocho criterios funcionales de la Fase 6 se sostienen con evidencia verificable: CI en verde
  sobre el commit auditado, suite del CLI estable en siete ejecuciones, protecciones de merge,
  ownership, artefactos derivados, idempotencia, permisos y bloqueo destructivo comprobadas.
- **No se declara el cierre formal completo** porque la coherencia documental —criterio explícito de
  esta revisión— tiene cinco discrepancias reales (D1–D5) y la excepción de la migración editada no
  está registrada. Ninguna exige cambiar el comportamiento del lifecycle.
- No se encontró ningún defecto funcional nuevo que obligue a reabrir la implementación.

Para completar el cierre formal, sin tocar código de producto:

1. Corregir conteos en `AGENTS.md` y `commands.md` (145/17 en el CLI; un único conteo para
   `module-catalog`).
2. Añadir ADR 033–037 al índice y una sección de lifecycle en `DEVELOPER-PLATFORM-ARCHITECTURE.md`
   (fila de Fase 6 con ADR 033–037).
3. Corregir ADR 035 §2 (qué comando de Prisma detecta una migración editada) y ADR 034 (`.env.example`
   es `mergeable`; `user-owned` es solo `README.md`).
4. Registrar en ADR 035/037 la edición de `add_multi_tenancy` como excepción única y documentada, con
   su efecto en `migrate dev` para aplicaciones anteriores a F6.1.

Estos cuatro ajustes son de documentación; una vez aplicados, la Fase 6 puede declararse cerrada sin
más reservas que los riesgos 3–6, que son de baja probabilidad y están acotados.

---

## 9. Recomendación sobre Fase 7

**No iniciar todavía.** Antes de abrir el siguiente incremento:

1. Aplicar los cuatro ajustes documentales del apartado 8 (media hora de trabajo, sin riesgo).
2. Aclarar el estado de Fase 7: `AGENTS.md` y ADR 018 la dan por completada (dos aplicaciones de
   validación). Si lo que se quiere es una fase nueva, debe definirse en un ADR con alcance distinto;
   si se reabre, el ADR debe decir por qué y qué criterios cambian.
3. Decidir la primera etiqueta `platform-v*`. `diff` y `upgrade` la necesitan para operar contra una
   versión publicada; hoy el flujo depende de etiquetas temporales en CI. Es una decisión de release:
   debe tomarla el responsable del repositorio, no un agente.
4. Resolver el camino destructivo autorizado con una copia real en un entorno desechable, y añadir la
   nota de restauración a `generated-apps.md`.

Con esas condiciones, la Fase 6 puede considerarse cerrada formalmente y el siguiente trabajo puede
empezar sobre una base verificada, sin arrastrar deuda documental.

---

## 10. Reproducción de esta revisión

```bash
# Estado y correspondencia con la PR
git status --short --branch
git rev-parse HEAD
gh pr view 10 --json state,headRefOid,baseRefOid,mergeCommit
git ls-remote origin refs/heads/main refs/pull/10/head

# Estabilidad de la suite del CLI
pnpm --filter @saint333/create-app test
pnpm --filter @saint333/create-app exec vitest run --no-file-parallelism
for i in 1 2 3 4 5; do
  pnpm --filter @saint333/create-app exec vitest run --maxWorkers=8
done

# Evidencia de CI del commit auditado
gh run view 48476081235 --json conclusion,headSha,jobs
```

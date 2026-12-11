# ADR 035 — Migraciones incrementales y recuperación

- **Estado:** Aceptado
- **Fecha:** 2026-12-09
- **Aprobado:** 2026-12-09, con las seis decisiones de §12 del plan de Fase 6 resueltas
- **Fase:** FASE 6 (evolución de base de datos)
- **Relacionado:** ADR 003 (una base de datos por aplicación), ADR 006 (multiempresa),
  ADR 029 (generador y migraciones filtradas), ADR 033 (metadatos), ADR 034 (ownership)

## Contexto

El generador de ADR 029 compone `schema.prisma` y filtra las migraciones reales por composición. Es
correcto para crear una aplicación, pero no contempla el paso siguiente: una versión nueva de un
módulo que añade una columna, un índice o una tabla debe llegar a las aplicaciones ya desplegadas.

Prisma no ofrece `migrate down` general. Una migración aplicada no se puede deshacer con una orden:
el rollback es una migración nueva o una restauración de backup. Cualquier diseño que prometa
reversión automática de todo es incorrecto.

## Decisión

### 1. Migraciones solo aditivas por release

Una versión nueva de un módulo **añade** carpetas de migración; nunca modifica ni borra una migración
ya publicada. El orden de ejecución es el lexicográfico de carpeta (`YYYYMMDDHHMMSS_nombre`), que es
el que Prisma ya usa; no se define un orden propio.

### 2. Detección y plan

- Pendientes: comparar `platform.lock.json → database.migrations` con las carpetas presentes y con
  `_prisma_migrations` en la base.
- Deriva local: si el desarrollador editó `schema.prisma`, lo detecta el merge de tres vías (ADR 034).
  Una migración ya aplicada que se edita no se detecta al aplicar: `prisma migrate deploy` no
  reejecuta ni revalida el contenido de las migraciones registradas, mientras que `prisma migrate dev`
  sí detecta la divergencia y puede pedir un reset del historial. Por eso la regla de §1 es una
  política de la plataforma, no una comprobación delegada a Prisma, y el CLI trata cualquier migración
  presente como inmutable (ADR 037 §2).
- El plan de migraciones se calcula y se muestra; no se ejecuta durante `--dry-run`.

### 3. Aplicación

- `prisma migrate deploy` es el único mecanismo de aplicación, y es idempotente por diseño.
- Las migraciones se aplican solo con `--migrate` explícito, nunca como efecto colateral de escribir
  archivos.
- Antes de aplicar una migración destructiva se exige una copia de la base: `--backup=<archivo
  existente y no vacío>` o, explícitamente, `--allow-destructive`. Sin una de las dos, el comando se
  niega antes de escribir nada y sale con código `6`. El CLI no ejecuta `pg_dump` por ti; la copia la
  genera el desarrollador.
- Tras `prisma migrate deploy` se compara la base con el esquema
  (`prisma migrate diff --from-config-datasource --to-schema --exit-code`). Si hay diferencias, la
  actualización no se declara correcta.
- El modo de tenancy se valida contra el manifiesto antes de aplicar.

### 4. Expand and Contract

Los cambios incompatibles se publican en dos releases: la N añade lo nuevo y mantiene lo viejo, la
N+1 elimina lo viejo. El manifiesto todavía no declara qué migración es `expand` y cuál `contract`:
la separación se garantiza por convención al escribir las migraciones, no por una comprobación del
CLI (pendiente).

### 5. Reversibilidad declarada

| Tipo de cambio | Reversible | Cómo |
|---|---|---|
| Añadir tabla/columna/índice | Sí | Migración compensatoria (drop) |
| Añadir constraint validado | Sí | Drop del constraint |
| Renombrar columna | Sí, con pérdida potencial | Compensatoria inversa + verificación de datos |
| Eliminar columna/tabla | **No automáticamente** | Restaurar desde backup; la compensatoria recrea estructura, no datos |
| Transformar datos | **No** | Backup + script de reversión explícito |
| Cambiar tipo con pérdida | **No** | Backup obligatorio |

### 6. Recuperación

- Backup del árbol afectado y `pg_dump` antes de operaciones destructivas.
- Journal de operación en curso en `.platform/journal.json` para restaurar el árbol si una escritura
  falla a mitad.
- `.platform/history.log` registra cada operación con una línea (`fecha, desde -> hasta, aplicados,
  eliminados, conflictos, migraciones`).
- La copia de `.platform/backup/<marca>/` es de los **archivos de código** que la actualización
  modificó, no de la base de datos. Para la base se usa el archivo indicado con `--backup`.
- No se implementa un comando `rollback`: la base se restaura con `pg_restore` desde una copia
  explícita, o se escribe una migración compensatoria.

### 7. Excepción registrada: `20261204120000_add_multi_tenancy`

La Fase 6.1 modificó una migración ya aplicada en la plataforma. Es la única excepción y queda
registrada aquí y en ADR 037 §2.1.

- **Qué se modificó:** `apps/api/prisma/migrations/20261204120000_add_multi_tenancy/migration.sql`.
  El bloque `DO` único que sumaba las filas sin `organization_id` de doce tablas se dividió en un
  bloque por tabla, cada uno con su propio `COUNT(*)` y su `RAISE EXCEPTION`.
- **Por qué fue necesario:** el generador atribuye cada sentencia al módulo de la tabla que modifica
  (ADR 037 §1). Un bloque con doce tablas no se puede atribuir a un módulo, y la migración debía poder
  dividirse por composición sin cambiar su efecto.
- **Alcance:** cambio de estructura y formato, no de semántica. Se comprueban las mismas filas con
  las mismas condiciones y el mismo mensaje de error; no cambia el esquema ni los datos.
- **Aplicaciones afectadas:** las generadas **antes de Fase 6.1** conservan el archivo anterior en su
  repositorio; las generadas después reciben la versión dividida con nombres
  `<origen>_<NN>_<módulo>`. `upgrade` no reescribe migraciones locales, así que una aplicación ya
  desplegada no recibe este archivo.
- **`migrate dev` frente a `migrate deploy`:** `deploy` no compara el contenido de las migraciones ya
  registradas, así que el historial sigue siendo válido. `migrate dev` detecta que el archivo aplicado
  cambió y puede pedir un reset; en una aplicación antigua, revisar el aviso antes de aceptarlo y usar
  `migrate deploy` (lo que hace `saint333 upgrade --migrate`) para aplicar cambios.
- **Qué deben hacer las aplicaciones anteriores a Fase 6.1:** seguir aplicando con `prisma migrate
  deploy`, no editar la migración y, si necesitan el formato nuevo, esperar a una versión de la
  plataforma que lo entregue con otro nombre, nunca una edición local.
- **Esta excepción no autoriza a modificar futuras migraciones aplicadas.** Cualquier cambio de
  esquema se publica como migración nueva (§1 y ADR 037 §2).

## Alternativas descartadas

- **Rollback automático de migraciones.** No existe en Prisma y no se puede garantizar para cambios
  con pérdida de datos. Prometerlo sería peor que no ofrecerlo.
- **Un historial de migraciones propio, paralelo a `_prisma_migrations`.** Duplica la fuente de
  verdad y se desincroniza.
- **Recomponer el esquema completo y aplicar `db push`.** No es versionado, no es determinista y
  puede destruir datos.
- **Migraciones centralizadas en la plataforma.** Contradice ADR 003: cada aplicación tiene su base de
  datos y su propio ciclo.
- **Ejecutar migraciones automáticamente al actualizar.** Un efecto colateral destructivo sin
  confirmación explícita.

## Consecuencias

- Las aplicaciones evolucionan su esquema de forma versionada, determinista y auditable.
- Los cambios destructivos exigen una decisión explícita y un backup previo; el coste es más pasos,
  no más riesgo.
- Los cambios incompatibles requieren dos releases (expand y contract), lo que alarga el ciclo pero
  mantiene la aplicación funcionando entre ambos.
- Las migraciones fallidas dejan la aplicación en un estado conocido, con backup e instrucciones de
  recuperación, y el comando sale con código 5.
- El lockfile de migraciones aplicadas pasa a formar parte de los metadatos (ADR 033).

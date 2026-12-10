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
- Deriva local: si el desarrollador editó `schema.prisma`, lo detecta el merge de tres vías (ADR 034);
  si editó una migración aplicada, Prisma falla por checksum. No se reimplementa esa comprobación.
- El plan de migraciones se calcula y se muestra; no se ejecuta durante `--dry-run`.

### 3. Aplicación

- `prisma migrate deploy` es el único mecanismo de aplicación, y es idempotente por diseño.
- Las migraciones se aplican solo con `--migrate` explícito, nunca como efecto colateral de escribir
  archivos.
- Antes de cualquier migración marcada como destructiva se exige `pg_dump`; sin backup, el comando se
  niega a continuar.
- El modo de tenancy se valida contra el manifiesto antes de aplicar.

### 4. Expand and Contract

El manifiesto declara qué migraciones son `expand` y cuáles `contract`. Un `upgrade` nunca aplica un
`contract` en el mismo paso que un `expand`: la release N añade lo nuevo y mantiene lo viejo, y la
N+1 elimina lo viejo.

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
- Journal de operación en curso en `.platform/` para reanudar o revertir una actualización
  interrumpida.
- `.platform/history.jsonl` registra cada operación y su resultado, incluido el identificador del
  backup.
- No se implementa un comando `rollback`: se restaura un backup de forma explícita o se escribe una
  migración compensatoria.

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

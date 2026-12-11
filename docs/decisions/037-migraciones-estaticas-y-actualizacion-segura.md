# ADR 037 — Migraciones estáticas y actualización segura

- **Estado:** Aceptado
- **Fecha:** 2026-12-10
- **Fase:** FASE 6.1 (corrección de defectos críticos del ciclo de vida)
- **Relacionado:** ADR 003 (una base de datos por aplicación), ADR 029 (generador y migraciones
  filtradas), ADR 033 (metadatos), ADR 034 (ownership), ADR 035 (migraciones y recuperación),
  ADR 036 (versionado)

## Contexto

La auditoría `docs/audits/2026-12-validacion-final-fase-6.md` reprodujo tres defectos críticos:

1. Una aplicación `core` que añadía `products` volvía a recibir `20261204120000_add_multi_tenancy`
   con **contenido distinto**: el generador filtraba sentencias por composición y reutilizaba el
   nombre. Prisma ya la tenía registrada como aplicada, así que las columnas nuevas nunca se
   ejecutaban y la API fallaba con `column products.organization_id does not exist`.
2. El cliente Prisma generado (`apps/api/src/infrastructure/prisma/generated/`) entraba en el lock y
   en la línea base como código administrado. Un segundo `upgrade` lo borraba y generaba conflictos.
3. Añadir un módulo no regeneraba el cliente Prisma ni los permisos nuevos: la aplicación no
   compilaba hasta ejecutar `pnpm db:generate` a mano, y los permisos requerían repetir el seed
   completo.

## Decisión

### 1. El contenido de una migración es estático

`composeMigrations` deja de filtrar sentencias por composición. Cada migración de origen se parte en
una migración por módulo propietario, con nombre determinista:

- una sentencia pertenece al módulo de la tabla que modifica directamente (`ALTER TABLE`, `UPDATE`,
  `CREATE/DROP TABLE`, índice o restricción por prefijo);
- si la sentencia no declara tabla propia (por ejemplo un `INSERT ... SELECT`), al módulo de la
  última tabla que referencia en el orden global topológico;
- una migración de origen que solo toca un módulo conserva su nombre original;
- si toca varios, cada parte se llama `<origen>_<NN>_<módulo>` con el índice calculado sobre todas
  las partes y ordenadas por dependencias y posición en el SQL.

Consecuencia: la misma sentencia produce el mismo nombre y el mismo contenido en cualquier
composición. Añadir un módulo **añade** migraciones (`add_catalog_02_products`,
`add_multi_tenancy_06_products`, ...) y no modifica las existentes.

### 2. Las migraciones del proyecto son inmutables

`collectPlan` trata cualquier migración presente en la aplicación como `keep-local`: no se reescribe
ni se elimina, aunque el destino ya no la tenga o su contenido difiera. Si una migración nueva del
destino cuyas sentencias ya están en el historial local (comparadas por sentencia, ignorando los
bloques `DO` de verificación), se descarta para no reaplicar columnas. El lock se reconstruye con las
migraciones **reales** del proyecto.

### 2.1 Excepción registrada

La propia Fase 6.1 necesitó editar `20261204120000_add_multi_tenancy/migration.sql` para dividir su
bloque `DO` de verificación en uno por tabla, porque el divisor atribuye sentencias por tabla. Fue un
cambio de forma, no de semántica, y ya estaba aplicado en la base de desarrollo de la plataforma. La
excepción, su efecto en `migrate dev` frente a `migrate deploy` y qué deben hacer las aplicaciones
anteriores a Fase 6.1 están en ADR 035 §7. **No se autoriza ninguna otra edición de migraciones
ya aplicadas.**

### 3. Los artefactos derivados quedan fuera del ownership

`isDerivedPath` excluye del lock y de la línea base, en generación y en actualización:

- `apps/api/src/infrastructure/prisma/generated/` (cliente Prisma),
- `*.tsbuildinfo`, `apps/web/next-env.d.ts`, `.eslintcache`,
- `.next/`, `dist/`, `node_modules/`, `.turbo/`.

Se siguen generando con sus herramientas (`prisma generate`, `pnpm build`) pero no cuentan como
cambios del desarrollador ni se copian, restauran o borran durante el merge.

### 4. El upgrade completa el ciclo de la base de datos

Con `--migrate`, tras `prisma migrate deploy` el CLI:

1. compara la base con el esquema
   (`prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code`) y no
   declara éxito si hay diferencias;
2. regenera el cliente Prisma si cambió el esquema o hay migraciones y existen `node_modules`; si no
   existen, avisa de que `pnpm install` lo hará en `postinstall`;
3. sincroniza permisos con `pnpm db:sync-permissions`, que ejecuta `prisma/seed.ts
   --permissions-only`: solo upserts de permisos y de su asignación a `SUPER_ADMIN`, sin crear
   usuarios ni tocar datos de negocio.

Nunca se ejecuta el seed completo durante una actualización.

### 5. Las migraciones destructivas se rechazan antes de escribir

Si una migración pendiente contiene `DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, `DELETE FROM` o un
cambio de tipo de columna, `upgrade` se detiene sin escribir nada (código `6`) salvo que se indique
`--backup=<archivo existente y no vacío>` o `--allow-destructive`.

- El CLI **no** ejecuta `pg_dump`: la copia de la base la aporta el desarrollador.
- No existe rollback automático de la base. El mensaje de error indica `pg_restore` y la ruta de la
  copia de archivos (`.platform/backup/<marca>/`), que es solo de código.
- Un fallo de un paso posterior (Prisma o permisos) devuelve `post-step-failed` con código `2` y un
  mensaje que dice exactamente qué quedó aplicado y cómo terminar.

## Alternativas descartadas

- **Migraciones nuevas de la plataforma para cada combinación de módulos.** Explota combinatoriamente
  y no cubre composiciones arbitrarias.
- **Un `baseline` de Prisma por aplicación.** Habría que reescribir el historial de cada app; Prisma
  dejaría de ser la fuente de verdad.
- **Reutilizar el nombre de migración con contenido incremental.** Es el defecto original: Prisma no
  reejecuta una migración registrada.
- **Que el CLI haga `pg_dump` automático.** Requiere el binario y credenciales en el entorno del
  desarrollador, y un dump grande puede tardar más que la propia actualización; se prefiere exigir una
  copia explícita.
- **Ejecutar el seed completo tras migrar.** Puede duplicar o sobrescribir datos del usuario.

## Consecuencias

- Una aplicación `core` que añade `products` recibe exactamente 4 migraciones nuevas y conserva las 11
  anteriores byte a byte; la API arranca y sirve los listados nuevos.
- El segundo `upgrade` es idempotente: `doctor` sin avisos, `diff` en cero y el cliente Prisma intacto.
- Las operaciones destructivas exigen un paso humano deliberado; el coste es más pasos, no más riesgo.
- El formato de nombre `<origen>_<NN>_<módulo>` es parte del contrato: cambiarlo rompería la
  inmutabilidad de las migraciones ya aplicadas.

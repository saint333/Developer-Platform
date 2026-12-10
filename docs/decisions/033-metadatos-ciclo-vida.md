# ADR 033 — Metadatos y ciclo de vida de las aplicaciones generadas

- **Estado:** Aceptado
- **Fecha:** 2026-12-09
- **Aprobado:** 2026-12-09, con las seis decisiones de §12 del plan de Fase 6 resueltas
- **Fase:** FASE 6 (ciclo de vida)
- **Relacionado:** ADR 005 (versionado), ADR 016 (GitHub Packages), ADR 028 (catálogo de módulos),
  ADR 029 (generador), ADR 032 (distribución del CLI), ADR 034 (ownership y merge),
  ADR 035 (migraciones), ADR 036 (compatibilidad)

## Contexto

El generador de ADR 029 compone un proyecto independiente y escribe `platform.config.json` con
`name`, `template`, `modules` y `tenancyMode`. Una vez escrita la aplicación, la plataforma no
conserva ninguna información sobre lo que creó: ni la versión con la que se generó, ni las versiones
de los módulos, ni las de los paquetes compartidos, ni el contenido de los archivos generados.

Sin esa información no se puede responder a las preguntas que exige cualquier actualización: ¿qué
versión tiene esta aplicación?, ¿qué cambió la plataforma desde entonces?, ¿qué archivos modificó el
desarrollador? Cualquier intento de actualizar sin esos datos es una sobrescritura.

## Decisión

La aplicación generada conserva tres artefactos con propietarios distintos:

1. **`platform.config.json`** — declarativo y revisable en PR. Mantiene el esquema actual
   (`name`, `template`, `modules`, `tenancyMode`) y añade `schemaVersion` y campos opcionales. El
   esquema sigue siendo estricto; la compatibilidad se gestiona con `schemaVersion` y valores por
   defecto, de modo que una configuración antigua sigue validando.
2. **`platform.lock.json`** — propiedad de la herramienta, no se edita a mano. Contiene
   `schemaVersion`, `generatedAt`, versión de plataforma y generador, `template`, `tenancyMode`,
   versiones de módulos, versiones de paquetes compartidos, `database` (proveedor, migraciones
   aplicadas, hash del esquema) y `files` (hash SHA-256 y clase de ownership por archivo).
3. **`.platform/`** — `baseline/<sha256>` con el contenido exacto de cada archivo en la última
   sincronización (deduplicado por hash) y `.platform/history.log` con una línea por operación
   (`fecha ISO`, `desde -> hasta`, `aplicados`, `eliminados`, `conflictos`, `migraciones`).

El actualizador **consume el generador existente**: la versión "nueva" de la aplicación se obtiene
ejecutando `planGeneration` en memoria con el catálogo de la versión destino, materializada desde el
tag `platform-v<X.Y.Z>` del repositorio de plataforma mediante `git archive`. No se duplican
plantillas ni se mantiene un segundo inventario de archivos.

## Alternativas descartadas

- **Un único `developer-platform.json`.** Mezcla datos que se revisan en PR con datos que genera la
  herramienta y con un journal que crece. Un archivo grande y ruidoso en cada actualización hace las
  revisiones insoportables y los conflictos de merge probables.
- **Solo hashes, sin contenido base.** Reduce el tamaño del repositorio, pero impide el merge de tres
  vías: sin el contenido original no hay forma de saber qué cambió cada parte.
- **Tags de git de la aplicación como línea base.** Más ligera, pero se rompe si el desarrollador
  reescribe historia, hace squash o trabaja con árbol sucio. Se documenta como alternativa si el
  tamaño del repositorio llega a importar.
- **Un segundo generador para actualizaciones.** Duplica la lógica de composición y crea dos fuentes
  de verdad que divergen con el tiempo.

## Consecuencias

- Las aplicaciones generadas a partir de F6.1 nacen actualizables; las anteriores no tienen línea
  base y requieren una adopción explícita (`--adopt`), que debe decidirse antes de implementar.
- El repositorio de cada aplicación crece con `.platform/baseline/` (del orden de unos pocos MB en
  una composición completa). La deduplicación por hash limita el crecimiento a los archivos que
  cambian.
- `platform.lock.json` es un archivo generado: se revisa, no se edita. Cualquier divergencia entre
  lock y árbol se detecta por hash y se reporta como modificación local.
- El actualizador depende del repositorio de plataforma en el tag destino (ADR 032). Publicar el CLI
  como paquete eliminaría esa dependencia y requeriría un ADR nuevo.
- El esquema de metadatos queda versionado desde el primer día (`schemaVersion`), lo que permite
  evolucionarlo sin romper aplicaciones antiguas.

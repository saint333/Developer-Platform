# ADR 034 — Ownership de archivos y merge de tres vías

- **Estado:** Aceptado
- **Fecha:** 2026-12-09
- **Aprobado:** 2026-12-09, con las seis decisiones de §12 del plan de Fase 6 resueltas
- **Fase:** FASE 6 (protección de personalizaciones)
- **Relacionado:** ADR 029 (generador), ADR 033 (metadatos y línea base), ADR 035 (migraciones)

## Contexto

Las aplicaciones generadas son modificadas por sus desarrolladores: formularios, validaciones,
servicios, endpoints propios, componentes visuales, integraciones externas. Cuando la plataforma
publica una versión nueva de un módulo, esos cambios deben sobrevivir.

El generador actual no puede ayudar: `FileSet` rechaza destinos no vacíos y no conserva el contenido
que escribió. Sin una clasificación de archivos y sin una comparación contra una versión base, la
única actualización posible es sobrescribir.

La regla obligatoria de la fase es explícita: **nunca sobrescribir automáticamente código
personalizado ni eliminar archivos modificados sin informar y obtener una decisión explícita.**

## Decisión

### 1. Tres clases de ownership

| Clase | Definición | Comportamiento |
|---|---|---|
| `managed` | Configuración e infraestructura que debe seguir a la plataforma (Docker, tsconfig, eslint, CI del proyecto) | Se actualiza si no fue modificado; si fue modificado → conflicto |
| `mergeable` | Código generado que el desarrollador puede modificar (`schema.prisma`, `AppModule`, navegación, módulos de negocio, seed) | Merge de tres vías; conflicto si ambas partes cambiaron |
| `user-owned` | Documentación que pasa a ser del desarrollador (hoy solo `README.md`) | Nunca se sobrescribe ni se borra; solo se informa |

La clase se deriva de la ruta del archivo generado en `ownership.ts`: una lista explícita de archivos
`managed`, un patrón para las migraciones y `mergeable` para el resto; `README.md` es el único
`user-owned`. No se crea un archivo de configuración nuevo para esto.

`.env.example` es `mergeable`, no `user-owned`: cada módulo nuevo añade variables y los secretos viven
en `.env`, que no se versiona. Si el desarrollador lo modifica, el merge conserva sus cambios o marca
conflicto, pero la plataforma puede añadir las variables nuevas.

### 2. Tabla de decisión

`base` = blob de `.platform/baseline/`; `ours` = archivo actual; `theirs` = contenido regenerado.

| # | base | ours | theirs | Acción |
|---|---|---|---|---|
| 1 | = | = base | ≠ base | Escribir theirs |
| 2 | = | ≠ base | = base | Conservar ours |
| 3 | = | ≠ base | ≠ base, ours == theirs | Conservar (convergieron) |
| 4 | = | ≠ base | ≠ base, ours ≠ theirs | **Conflicto**: no escribir |
| 5 | ausente | ausente | presente | Añadir theirs |
| 6 | ausente | presente | presente, distintos | **Conflicto**: ambos crearon el archivo |
| 7 | presente | ausente (borrado local) | ≠ base | **Conflicto**: borrado local + cambio de plataforma |
| 8 | presente | ausente | = base | Mantener borrado |
| 9 | presente | = base | ausente | Eliminar (la plataforma lo retiró y nadie lo tocó) |
| 10 | presente | ≠ base | ausente | **Conflicto**: nunca eliminar código modificado |

Los casos 4, 6, 7 y 10 no escriben ni borran nada, dejan el archivo intacto, escriben una copia
`*.platform-new` para revisión manual y fuerzan el código de salida 3.

### 3. Implementación del merge

`git merge-file` (implementación de referencia de diff3) sobre archivos temporales. Si git no está
disponible, el archivo se trata como conflicto manual, nunca como sobrescritura.

## Alternativas descartadas

- **Sobrescritura con backup.** Simple, pero convierte cada actualización en una restauración manual y
  garantiza conflictos en los archivos que el desarrollador toca con más frecuencia.
- **Parches versionados propios.** Requieren mantener un formato de parche, su aplicación y su
  validación; duplican lo que el merge de tres vías ya resuelve con la línea base.
- **Añadir `node-diff3` o escribir un diff3 propio.** Dependencia nueva o código delicado sin
  necesidad: `git merge-file` ya está disponible donde el generador usa git.
- **Marcar archivos como "no modificar" y bloquearlos.** Contradice el propósito de la plataforma:
  las aplicaciones generadas existen para ser adaptadas.
- **Ownership declarado por el desarrollador en un archivo de configuración.** Traslada a cada
  proyecto una decisión que la plataforma ya conoce por el origen de cada archivo.

## Consecuencias

- Ningún archivo modificado por el desarrollador se pierde: como máximo queda en conflicto y se
  informa.
- Los archivos `managed` sin modificar siguen a la plataforma automáticamente; los `mergeable` se
  fusionan; los `user-owned` nunca se tocan.
- Los conflictos son visibles y accionables (`*.platform-new`), no silenciosos.
- El merge es por líneas: cambios de formato masivos en un archivo generado producen conflictos
  legítimos. Se mitiga no reordenando nunca archivos generados entre versiones.
- `schema.prisma` es el archivo con más probabilidad de conflicto, porque el desarrollador añade
  modelos propios. Se documenta un bloque marcado para modelos propios y se valida el resultado con
  `verifyManifests` antes de escribir.

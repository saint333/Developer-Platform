# ADR 036 — Versionado y compatibilidad de plataforma y módulos

- **Estado:** Aceptado
- **Fecha:** 2026-12-09
- **Aprobado:** 2026-12-09, con las seis decisiones de §12 del plan de Fase 6 resueltas
- **Fase:** FASE 6 (versionado)
- **Relacionado:** ADR 005 (versionado), ADR 016 (GitHub Packages), ADR 028 (manifiestos),
  ADR 029 (generador), ADR 032 (distribución del CLI), ADR 033 (metadatos)

## Contexto

Los 19 manifiestos de módulo declaran `version: 0.1.0` fija. No hay compatibilidad mínima, ni
deprecaciones, ni cambios incompatibles declarados, ni relación entre la versión de un módulo y las
migraciones que introduce. Los paquetes compartidos sí usan SemVer y Changesets, pero nada conecta su
versión con la de la aplicación generada.

Sin ese sistema, una actualización no puede distinguir un parche seguro de un cambio incompatible, y
la regla de "no recibir automáticamente una actualización incompatible" no se puede cumplir.

## Decisión

### 1. Tres niveles de versión, independientes

| Nivel | Dónde vive | Quién lo sube |
|---|---|---|
| Plataforma | Tag `platform-v<X.Y.Z>` del repositorio | Release de la plataforma |
| Módulo | `version` del manifiesto en `tooling/module-catalog` | El cambio que modifica el módulo |
| Paquete compartido | `package.json` + Changesets | Changesets, como hoy |

La versión de la aplicación es la combinación registrada en `platform.lock.json`: versión de
plataforma, versión del generador, versiones de módulos y versiones de paquetes. No se inventa una
"versión de aplicación" propia.

### 2. SemVer por módulo

- **Patch:** corrección sin cambio de contrato ni de esquema.
- **Minor:** funcionalidad nueva compatible; puede añadir migraciones aditivas.
- **Major:** cambio incompatible (contrato, permiso, modelo o migración destructiva). Requiere
  `--allow-major` explícito en `upgrade`.

Un módulo declara además la versión mínima de plataforma con la que funciona. Si la aplicación está
por debajo, `upgrade` sale con código 4 y no escribe.

### 3. Reglas de compatibilidad

- Un `upgrade` sin `--allow-major` nunca aplica un major.
- Un major de un módulo exige que sus dependencias declaradas estén en una versión compatible.
- Las deprecaciones se anuncian con al menos un minor de antelación y se registran en el manifiesto.
- Los paquetes compartidos se actualizan con versión exacta en `package.json`; nunca con rango.
- La actualización de un paquete no regenera la aplicación: es un cambio de dependencia, no de
  estructura (ADR 033, §3 del plan de Fase 6).

### 4. Relación módulo ↔ migraciones

Cada migración nueva se asocia a la versión del módulo que la introduce. Un `upgrade` que sube un
módulo de minor o major aplica sus migraciones; un patch no introduce migraciones.

## Alternativas descartadas

- **Una única versión global para todo (plataforma = módulos = paquetes).** Obliga a subir todo a la
  vez y hace imposible actualizar un módulo sin arrastrar los demás.
- **Rangos `^` en las dependencias de las aplicaciones generadas.** Deriva silenciosa entre
  generación e instalación; contradice la reproducibilidad que exige el ciclo de vida.
- **Versionado por fecha o por commit.** No comunica compatibilidad y no permite decidir si una
  actualización es segura.
- **Actualización automática de dependencias.** Contradice AGENTS.md §13: los proyectos generados
  consumen versiones explícitas y ninguna actualización es automática.
- **Un major de plataforma por cada cambio de módulo.** Convierte cada parche en una decisión de
  plataforma y bloquea la evolución incremental.

## Consecuencias

- Una aplicación puede actualizar un módulo sin tocar los demás, y sabe de antemano si el salto es
  seguro.
- Los majors requieren una decisión explícita; el coste es una confirmación, no un riesgo.
- Los manifiestos pasan a tener mantenimiento real: subir la versión de un módulo es parte del cambio
  que lo modifica, no un paso opcional.
- Las migraciones quedan ligadas a versiones de módulo, lo que permite planificar la actualización
  antes de aplicarla.
- La versión de plataforma depende de un tag del repositorio (ADR 032); el lifecycle sigue
  necesitando ese tag aunque el CLI se distribuya como paquete (ADR 038).
- Las aplicaciones generadas no incluyen `pnpm-lock.yaml` (decisión de §12 del plan de Fase 6): la
  generación no instala dependencias. Las versiones exactas de framework y paquetes compartidos quedan
  fijadas en `package.json` y en `platform.lock.json`, y `doctor` advierte si falta el lockfile.

## Addendum (2026-12-10)

La línea base pasa a `0.1.0` en `PLATFORM_VERSION`, `GENERATOR_VERSION` y
`tooling/cli/package.json`; la generación se distribuye como `@saint333/create-app` (ADR 038). Las
reglas de este ADR no cambian: `diff` y `upgrade` siguen resolviendo `platform-vX.Y.Z` desde el
repositorio hasta que exista un mecanismo de descarga de versiones empaquetadas. No se crea ninguna
etiqueta ni release en este cambio.

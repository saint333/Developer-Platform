# Auditoría de cierre — Fase 6 (ciclo de vida de aplicaciones generadas)

**Fecha:** 2026-12-09
**Rama:** `feat/phase-6-lifecycle-plan` (sin push)
**Alcance:** ADR 033–036, `tooling/cli/src/lifecycle/`, bin `saint333`, job `upgrade-app` y documentación.
**Plan de referencia:** [`phase-6-lifecycle-plan.md`](phase-6-lifecycle-plan.md).

## 1. Qué resuelve la fase

Una aplicación generada era un punto final: nada registraba con qué versión se creó, no se podía
saber si alguien tocó un archivo, y la única forma de incorporar mejoras era regenerar a mano. La
Fase 6 añade procedencia, diagnóstico y actualización sin perder trabajo:

- `platform.config.json` declara la composición; `platform.lock.json` y `.platform/baseline/`
  registran qué se generó, con qué versión y con qué hash.
- `saint333 doctor|outdated|diff|upgrade` leen ese estado y, solo `upgrade`, escriben.

## 2. Estado por subfase

| Subfase | Estado | Commit |
|---|---|---|
| F6.1 — Metadatos y línea base (T6.1–T6.3) | Completada | `9c0af21` |
| D1 — Versiones publicadas de `ui`/`layouts` | Corregida | `a2d1b66` |
| F6.2 — `doctor` y `outdated` (T6.4–T6.7) | Completada | `b09a18c` |
| F6.3 — Destino, tres vías y `diff` (T6.8–T6.11) | Completada | `bfbb82e` |
| F6.4 — Aplicación segura (T6.12–T6.15) | Completada | `a92e3bb`, `7cb4078` |
| F6.5 — Módulos, CI y documentación (T6.16–T6.20) | Parcial | `19ef555` |

## 3. Entregado

### Metadatos de procedencia
`lifecycle/lock.ts` define el esquema Zod del lock (`schemaVersion` 1, versión de plataforma y
generador, plantilla, tenancy, módulos, paquetes, migraciones, `schemaHash` y hash + owner de cada
archivo). `lifecycle/ownership.ts` clasifica en `managed`, `mergeable` y `user-owned` (solo
`README.md` es del desarrollador). `generate.ts` construye lock y línea base en memoria (paso 9.5) y
`validate-generated.ts` rechaza una generación cuyo lock no cubra exactamente los archivos escritos.

### Diagnóstico
`saint333 doctor` localiza la app desde cualquier subdirectorio, valida config y lock, compara el
contenido con los hashes y reporta modificados, ausentes, nuevos, migraciones no declaradas y
problemas. Una app anterior a Fase 6 se informa como «sin línea base» y no se bloquea. `outdated`
compara los paquetes del lock con GitHub Packages y clasifica el salto (patch/minor/major), con
`--offline` para entornos sin credenciales.

### Comparación
`saint333 diff` materializa la versión destino con `git archive` de `platform-v<X.Y.Z>`, compone el
árbol «theirs» en memoria con el mismo generador y clasifica cada archivo en seis resultados: sin
cambios, aplicar, eliminar, conservar el cambio, respetar el borrado o conflicto. Sin etiqueta el
comando falla con código 1 en lugar de comparar contra un árbol irreproducible.

### Aplicación
`saint333 upgrade` escribe solo los casos seguros. Copia el original a `.platform/backup/<marca>/`
con un journal, restaura el árbol si una escritura falla (código 2) y, en conflictos, deja el archivo
intacto y la versión de la plataforma en `<ruta>.platform-new` (código 3). Recalcula lock y línea
base con el contenido real, poda blobs huérfanos y anota una línea por operación en
`.platform/history.log`. `--module` añade módulos reutilizando el mismo merge; la retirada queda
fuera de la fase (ADR 036). Un salto de versión mayor exige `--allow-major` (código 4).

## 4. Verificaciones ejecutadas

| Comprobación | Resultado |
|---|---|
| `pnpm --filter @saint333/create-app lint` | Sin errores |
| `pnpm --filter @saint333/create-app typecheck` | Sin errores |
| `pnpm --filter @saint333/create-app test` | 135 pruebas en 17 archivos, todas en verde |
| `pnpm --filter @saint333/create-app build` | Correcto |
| Generación `core,products` | 145 archivos de proyecto, 13 modelos, 3 migraciones, 144 blobs |
| `doctor` sobre app recién generada | Metadatos OK, integridad 0/0/0, sin migraciones pendientes |
| `doctor` tras modificar y añadir archivos | Detecta 1 modificado y 1 nuevo con aviso accionable |
| `outdated` contra GitHub Packages | `ui` 0.1.2, `layouts` 0.1.2 y `api-client` 0.2.0 al día |
| `diff` sobre app intacta | 0 cambios |
| `diff` tras personalizar `README.md` | «Conservar tus cambios», sin conflictos |
| `diff` con archivo borrado y modificado en destino | Conflicto, nada escrito |
| `diff --to` versión inexistente | Código 1 con la lista de etiquetas disponibles |
| `upgrade --module=products` sobre app `core` | 35 archivos, config y lock actualizados, `doctor` limpio, `diff` posterior en 0 |
| Migraciones de la app actualizada en PostgreSQL 17 | 3 migraciones aplicadas, 14 tablas |
| Fallo de escritura inyectado | Árbol restaurado byte a byte, journal eliminado |
| Fallo de migración inyectado | Código 5, copia conservada |

Las pruebas automáticas cubren además los diez casos de la tabla de decisión del merge, la
clasificación SemVer, la detección de la app, el lock inválido, el lock ausente y la materialización
de etiquetas (orden, versión concreta, etiqueta inexistente y formato inválido).

## 5. Hallazgos corregidos durante la fase

1. **Fin de línea dependiente de la máquina.** El generador copiaba el fin de línea del repositorio,
   así que con `core.autocrlf` los hashes de la línea base dependían del sistema y el árbol de una
   etiqueta no coincidía con una generación limpia (52 «cambios» fantasma en una app intacta). Ahora
   todo el proyecto se escribe en LF y `diff` no cuenta CRLF/LF como cambio.
2. **`git archive` y rutas de Windows.** Extraer con shell corrompía rutas `C:\…`; se cambió a
   `execFileSync` con ruta relativa y `-c core.autocrlf=false` para comparar el contenido etiquetado.
3. **Versiones de paquetes desactualizadas.** `PUBLISHED_VERSIONS` apuntaba a una versión de `ui` y
   `layouts` distinta de la publicada (0.1.2).
4. **Metadatos mezclados con el proyecto.** `.platform/` y `*.platform-new` se excluyen del lock y de
   la línea base: son artefactos de la herramienta, no código de la aplicación.

## 6. Pendientes y limitaciones

| Tema | Estado | Motivo |
|---|---|---|
| T6.15 con `pnpm db:deploy` dentro de la app | No ejecutado | Requiere instalar las dependencias de la app (registry o `.tgz`); las migraciones sí se validaron con el binario de Prisma sobre PostgreSQL 17 |
| T6.17 — fixtures de apps antiguas | Pendiente | Sin etiqueta de release publicada no existe una «versión anterior» reproducible que empaquetar |
| T6.18 — job `upgrade-app` | Escrito, sin ejecutar | Requiere GitHub Actions |
| T6.20 — E2E Playwright sobre app actualizada | Pendiente | Necesita instalación, base sembrada, build y navegador; mismo pendiente de navegador que la Fase 5 |
| Primera etiqueta `platform-v*` | Sin crear | `diff`/`upgrade` la necesitan; es una decisión de release, no de código |

## 7. Cómo reproducir

```bash
pnpm --filter @saint333/create-app run build
git tag platform-v0.0.0 HEAD          # versión destino local
node tooling/cli/dist/index.js demo --modules=core --out=/tmp --no-git --no-install
node tooling/cli/dist/saint333.js doctor --dir /tmp/demo
node tooling/cli/dist/saint333.js diff --dir /tmp/demo
node tooling/cli/dist/saint333.js upgrade --module=products --dir /tmp/demo
node tooling/cli/dist/saint333.js doctor --dir /tmp/demo
git tag -d platform-v0.0.0
```

## 8. Conclusión

La fase cumple su objetivo: una aplicación generada sabe de dónde viene, puede diagnosticarse sin
escribir y puede actualizarse sin pisar código propio. Los cuatro riesgos que más importaban
—sobrescribir personalizaciones, actualización a medias, migraciones destructivas y deriva entre
generador y actualizador— están cubiertos con copia previa, journal, restauración, `--migrate`
explícito y un único motor de composición. Lo que falta es validación en CI y en navegador, no
funcionalidad.

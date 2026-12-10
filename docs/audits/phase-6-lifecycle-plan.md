# Fase 6 — Ciclo de vida y actualización de aplicaciones generadas: plan

- **Fecha:** 2026-12-09
- **Alcance:** diseño técnico del ciclo de vida (metadatos, ownership, merge, migraciones, CLI,
  recuperación) y plan incremental. **No implementa cambios.**
- **Diagnóstico asociado:** [`2026-12-fase-6-lifecycle-diagnosis.md`](./2026-12-fase-6-lifecycle-diagnosis.md)
- **ADR:** 033 (metadatos), 034 (ownership y merge), 035 (migraciones y recuperación),
  036 (versionado y compatibilidad), todos en estado *Aceptado*.
- **Estado:** aprobado. Las seis decisiones de §12 están resueltas (2026-12-09).
- **Ejecución:** F6.1 (T6.1–T6.3), F6.2 (T6.4–T6.7), F6.3 (T6.8–T6.11) y F6.4 (T6.12–T6.14;
  T6.15 parcial) completadas el 2026-12-09.
- **Corrección F6.1 (2026-12-10):** tras la auditoría independiente que dictaminó NO APROBADA se
  corrigieron la composición de migraciones, el ownership de artefactos derivados, el ciclo de
  Prisma/permisos y la protección destructiva (ADR 037). Estado por defecto y evidencias en
  [`2026-12-correcciones-fase-6-1.md`](./2026-12-correcciones-fase-6-1.md).

## 1. Principios

1. **El actualizador no es un segundo generador.** La versión "nueva" de la aplicación se obtiene
   ejecutando `planGeneration` en memoria con el catálogo de la versión destino. No hay plantillas
   duplicadas, ni formato de parche propio, ni segunda fuente de verdad.
2. **Nada se sobrescribe ni se elimina sin decisión explícita.** Los conflictos se informan, no se
   resuelven por heurística.
3. **Los siete procesos están separados** (§3). Actualizar un paquete no regenera la aplicación;
   aplicar una migración no reescribe código.
4. **La aplicación sigue siendo independiente.** El actualizador es una herramienta de desarrollo;
   no introduce dependencias de ejecución.
5. **Fallo seguro.** Toda operación deja el árbol en el estado inicial o en el final, nunca
   intermedio.

## 2. Arquitectura

```mermaid
flowchart TB
  subgraph APP["Aplicación generada (repo independiente)"]
    CFG["platform.config.json<br/>declarativo, revisable"]
    LOCK["platform.lock.json<br/>propiedad de la herramienta"]
    BASE[".platform/baseline/<br/>blobs content-addressed"]
    HIST[".platform/history.log<br/>journal append-only"]
    CODE["código + prisma + migraciones"]
  end

  subgraph CLI["tooling/cli (un paquete, dos bins)"]
    DET["detect: localizar app y validar metadatos"]
    DOC["doctor"]
    OUT["outdated"]
    DIFF["diff"]
    UPG["upgrade"]
    MERGE["merge 3 vías"]
    MIG["plan de migraciones"]
    SAFE["staging + journal + backup + lock"]
  end

  subgraph PLAT["Developer Platform @ tag destino"]
    CAT["catálogo + manifiestos"]
    GEN["planGeneration (en memoria)"]
    VAL["validateGeneratedProject"]
  end

  REG[("GitHub Packages")]
  PG[("PostgreSQL")]

  CFG --> DET
  LOCK --> DET
  BASE --> MERGE
  CODE --> MERGE
  DET --> DOC & OUT & DIFF & UPG
  OUT --> REG
  UPG --> GEN
  CAT --> GEN
  GEN --> MERGE
  MERGE --> SAFE
  SAFE --> CODE
  SAFE --> MIG
  MIG --> PG
  SAFE --> LOCK
  SAFE --> HIST
  SAFE --> VAL
```

### 2.1 Componentes y responsabilidades

| Componente | Responsabilidad | Reutiliza |
|---|---|---|
| `detect` | Localizar la app subiendo directorios, validar `platform.config.json` y `platform.lock.json` | Esquema Zod de `platform.config.json` |
| `doctor` | Informe de estado: versión, integridad, módulos, paquetes, migraciones, problemas | `detect`, hashes |
| `outdated` | Consultar GitHub Packages y comparar con el lock | Registry HTTP / `npm view` |
| `diff` | Comparación de tres vías sin escribir | `planGeneration`, merge |
| `upgrade` | Aplicar cambios seguros, migrar, validar, registrar | `FileSet` (contenido), `validateGeneratedProject`, `verifyManifests` |
| `merge` | Clasificación y fusión archivo a archivo | `git merge-file` |
| `safe-writer` | Staging, journal, backup, lock de concurrencia, escritura atómica | — (pieza nueva) |

### 2.2 Materialización de la versión destino

El generador lee del árbol de trabajo (`repoRoot`). Para actualizar a una versión concreta:

1. El CLI exige que el repositorio de plataforma contenga el tag `platform-v<X.Y.Z>`.
2. Materializa ese tag con `git archive` en un directorio temporal y ejecuta la composición con
   `repoRoot` = temporal.
3. Si no hay git o el tag no existe → error accionable (código 1), sin escribir nada.
4. Fallback documentado: operar sobre el árbol actual solo si su versión declarada coincide con
   `--to`.

Sin dependencias nuevas: git ya se usa en la generación.

## 3. Los siete procesos

| Proceso | Mecanismo | ¿Toca código generado? | ¿Toca BD? |
|---|---|---|---|
| 1. Dependencias npm | `package.json` con versiones exactas + lockfile | Solo `package.json`/lockfile | No |
| 2. Paquetes compartidos | Bump de versión exacta en `package.json` | No | No |
| 3. Estructura generada | Merge de tres vías archivo a archivo | Sí, con merge | No |
| 4. Módulos funcionales | Composición + merge + migraciones del módulo | Sí, con merge | Sí |
| 5. Migraciones BD | `prisma migrate deploy` de migraciones nuevas | No (solo añade carpetas) | Sí |
| 6. Configuración | `platform.config.json` gestionado por la herramienta | Sí, gestionado | No |
| 7. Personalizaciones | Nunca se tocan sin decisión explícita | No | No |

## 4. Metadatos

### 4.1 `platform.config.json` (declarativo, revisable en PR)

Se mantiene el esquema actual y se añaden campos **opcionales** para no romper configuraciones
existentes (el esquema es estricto, así que la compatibilidad se gestiona con `schemaVersion` y
valores por defecto):

```json
{
  "schemaVersion": 1,
  "name": "tienda-ropa",
  "template": "app",
  "modules": ["core", "products", "customers", "sales"],
  "tenancyMode": "multi"
}
```

### 4.2 `platform.lock.json` (propiedad de la herramienta)

```json
{
  "schemaVersion": 1,
  "generatedAt": "2026-12-09T10:00:00.000Z",
  "platform": { "version": "0.6.0", "generator": "@saint333/create-app@0.6.0" },
  "template": "app",
  "tenancyMode": "multi",
  "modules": {
    "core": { "version": "0.1.0" },
    "products": { "version": "0.1.0" }
  },
  "packages": {
    "@saint333/ui": "0.1.2",
    "@saint333/layouts": "0.1.2",
    "@saint333/api-client": "0.2.0"
  },
  "database": {
    "provider": "postgresql",
    "migrations": ["20260101000000_init", "20260102000000_products"],
    "schemaHash": "sha256:…"
  },
  "files": {
    "apps/api/src/app.module.ts": { "sha256": "…", "owner": "mergeable" },
    "apps/api/prisma/schema.prisma": { "sha256": "…", "owner": "mergeable" },
    "docker-compose.yml": { "sha256": "…", "owner": "managed" },
    "README.md": { "sha256": "…", "owner": "user-owned" }
  }
}
```

### 4.3 `.platform/`

- `baseline/<sha256>`: contenido exacto de cada archivo en la última sincronización. Deduplicado por
  hash; solo crece con archivos nuevos o modificados por la plataforma. Permite el merge sin depender
  de la historia de git de la app, que el desarrollador puede reescribir.
- `.platform/history.log`: una línea por operación (`fecha ISO`, `desde -> hasta`, `aplicados`,
  `eliminados`, `conflictos`, `migraciones`). Append-only, sin secretos.

**Por qué no un único `developer-platform.json`:** mezcla datos que se revisan en PR con datos que
genera la herramienta y con un journal que crece. Un archivo grande y ruidoso en cada actualización
hace las revisiones insoportables y los conflictos de merge probables.

**Alternativa descartada:** usar tags de git de la app como línea base. Más ligera, pero se rompe si
el desarrollador reescribe historia, hace squash o trabaja con árbol sucio.

### 4.4 Lockfile de dependencias

Las aplicaciones generadas **no incluyen `pnpm-lock.yaml`**: la generación no ejecuta `pnpm install`
y no se quiere introducir una instalación de red en un proceso que hoy es determinista y offline. El
lockfile lo crea el desarrollador en su primera instalación y pasa a formar parte de su repositorio.
`doctor` advierte de su ausencia como problema de reproducibilidad, no como error. Las versiones de
los paquetes compartidos y del framework sí quedan fijadas de forma exacta en `package.json` y en
`platform.lock.json`.

## 5. Ownership y merge

### 5.1 Clases

| Clase | Definición | Comportamiento |
|---|---|---|
| `managed` | Configuración e infraestructura que debe seguir a la plataforma (Docker, tsconfig, eslint, CI del proyecto) | Se actualiza si no fue modificado; si fue modificado → conflicto |
| `mergeable` | Código generado que el desarrollador puede modificar (`schema.prisma`, `AppModule`, navegación, módulos de negocio, seed) | Merge de tres vías; conflicto si ambas partes cambiaron |
| `user-owned` | Nace de la plataforma pero pasa a ser del desarrollador (README, `.env.example`) | Nunca se sobrescribe; solo se informa |

La clase se deriva del origen que ya conoce el generador (`plantilla:`, `transformado:`,
`generado:`) más patrones de ruta, y se declara en `base.ts` y en los manifiestos.

### 5.2 Tabla de decisión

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

Los casos 4, 6, 7 y 10 no escriben ni borran nada y fuerzan salida 3. El archivo se deja intacto y se
escribe una copia `*.platform-new` para revisión manual.

### 5.3 Implementación

`git merge-file` (implementación de referencia de diff3) sobre archivos temporales. Si git no está
disponible, el archivo se trata como conflicto manual, nunca como sobrescritura. Sin dependencias
nuevas; se descarta añadir `node-diff3` o escribir un diff3 propio.

## 6. CLI

Un solo paquete (`tooling/cli`), dos bins: `create-saint333-app` (sin cambios) y `saint333`
(ciclo de vida). Evita un paquete nuevo y comparte catálogo, composición y validación. El nombre del
bin de ciclo de vida es **`saint333`** (decisión de §12): corto, sin colisión con el generador y sin
obligar a renombrar el comando existente.

| Comando | Propósito | Flags | Escribe |
|---|---|---|---|
| `saint333 doctor` | Estado: versión, metadatos, módulos, paquetes, migraciones pendientes, archivos modificados, problemas | `--json` | No |
| `saint333 outdated` | Actualizaciones disponibles con riesgo (patch/minor/major) | `--json`, `--offline` | No |
| `saint333 diff` | Comparación de tres vías por archivo | `--to <v>`, `--module <m>`, `--json` | No |
| `saint333 upgrade` | Aplica cambios seguros; deja conflictos intactos | `--to <v>`, `--module <m>`, `--dry-run`, `--check`, `--allow-major`, `--migrate`, `--no-install`, `--yes`, `--json` | Sí |
| `saint333 history` | Historial de actualizaciones y backups disponibles | `--json` | No |

**Descartados:** `platform upgrade --check` como comando propio (es `upgrade --check`, útil en CI);
`platform rollback` (no existe rollback general de migraciones; se sustituye por `history` y
restauración explícita de backup); `platform patch` (parches propios duplican el merge).

### 6.1 Códigos de salida

| Código | Significado |
|---|---|
| 0 | Correcto, sin cambios o todo aplicado |
| 1 | Error de uso o validación (config, lock, tag inexistente) |
| 2 | Se escribió pero falló un paso posterior (install/typecheck) |
| 3 | Conflictos que requieren intervención manual; nada conflictivo se escribió |
| 4 | Versiones incompatibles (major sin `--allow-major`, `minPlatform` no cumplido) |
| 5 | Migración fallida; backup disponible |

### 6.2 Flujo de `upgrade`

```mermaid
sequenceDiagram
  participant Dev
  participant CLI
  participant Plat as Plataforma @ tag
  participant App as App
  participant DB as PostgreSQL

  Dev->>CLI: saint333 upgrade --to 0.6.0 --dry-run
  CLI->>App: detect + validar lock + verificar hashes
  CLI->>Plat: materializar tag (git archive) y planGeneration
  CLI->>CLI: merge 3 vías (base/ours/theirs)
  CLI->>CLI: plan de migraciones + compatibilidad
  CLI-->>Dev: plan (seguros / conflictos / migraciones / riesgos)
  Dev->>CLI: saint333 upgrade --to 0.6.0 --yes
  CLI->>CLI: lock de actualización + backup + staging
  CLI->>App: escribir solo cambios seguros (atómico)
  CLI->>DB: prisma migrate deploy (si --migrate)
  CLI->>App: validateGeneratedProject + typecheck
  CLI->>App: actualizar lock + history
  CLI-->>Dev: resultado + conflictos pendientes
```

### 6.3 Salida de `doctor`

```
Aplicación: tienda-ropa
Plataforma: 0.6.0 (generador @saint333/create-app@0.6.0)
Tenancy: multi
Módulos: core 0.1.0, products 0.1.0, customers 0.1.0, sales 0.1.0

Metadatos      OK (schemaVersion 1)
Integridad     3 archivos modificados localmente
Paquetes       @saint333/ui 0.1.2 → 0.1.3 (patch)
Migraciones    1 pendiente (20260201000000_sales_index)
Problemas      1 advertencia: lockfile ausente
```

## 7. Migraciones

### 7.1 Reglas

1. **Solo aditivas por release.** Una versión nueva de un módulo añade carpetas de migración; nunca
   modifica ni borra una migración publicada.
2. **Orden determinista.** Orden lexicográfico de carpeta (`YYYYMMDDHHMMSS_nombre`), el que Prisma ya
   usa. Sin orden propio.
3. **Detección de pendientes.** Comparar `platform.lock.json → database.migrations` con las carpetas
   presentes y con `_prisma_migrations` en la base.
4. **Detección de deriva local.** Si el desarrollador editó `schema.prisma`, el merge lo detecta; si
   editó una migración aplicada, Prisma falla por checksum (red de seguridad nativa).
5. **Backup antes de destructivas.** `pg_dump` obligatorio; sin backup, el comando se niega.
6. **Idempotencia.** `prisma migrate deploy` es idempotente por diseño; el plan se calcula, no se
   re-ejecuta.
7. **Single y multi tenancy.** Las migraciones se filtran por composición como hoy; el modo de
   tenancy se valida contra el manifiesto antes de aplicar.

### 7.2 Reversibilidad real

| Tipo de cambio | Reversible | Cómo |
|---|---|---|
| Añadir tabla/columna/índice | Sí | Migración compensatoria (drop) |
| Añadir constraint validado | Sí | Drop del constraint |
| Renombrar columna | Sí, con pérdida potencial | Compensatoria inversa + verificación de datos |
| Eliminar columna/tabla | **No automáticamente** | Restaurar desde backup; la compensatoria recrea estructura, no datos |
| Transformar datos | **No** | Backup + script de reversión explícito |
| Cambiar tipo con pérdida | **No** | Backup obligatorio |

No se promete rollback automático: Prisma no tiene `migrate down` general y el rollback es una
migración nueva o una restauración (ADR 035).

### 7.3 Expand and Contract

Se aplica cuando un cambio rompe compatibilidad con datos o código existente: la release N añade lo
nuevo y mantiene lo viejo (expand), la N+1 elimina lo viejo (contract). El manifiesto declara qué
migraciones son `expand` y cuáles `contract`, de modo que `upgrade` nunca aplique un `contract` en el
mismo paso que un `expand`.

## 8. Seguridad y recuperación

| Medida | Implementación |
|---|---|
| Dry-run | `--dry-run` y `--check` no escriben; verificado por hash del árbol |
| Staging | Los cambios se preparan en un directorio temporal y se publican al final |
| Escritura atómica | Reemplazo por archivo con `rename`; sin escrituras parciales |
| Backup | Copia del árbol afectado + `pg_dump` antes de migraciones destructivas |
| Journal | `.platform/history.log` + journal de operación en curso para reanudar o revertir |
| Lock | Archivo de bloqueo con PID y timestamp; rechaza actualizaciones concurrentes |
| Validación de rutas | Toda ruta destino se resuelve y se comprueba que queda dentro de la app |
| Registro | Operaciones y resultados, sin secretos ni tokens |
| Fallo seguro | Cualquier error deja el árbol en el estado inicial o en el final |

## 9. Plan incremental

### F6.1 — Fundamentos: metadatos y línea base

| ID | Objetivo | Archivos | Deps | Riesgos | Pruebas | Aceptación |
|---|---|---|---|---|---|---|
| T6.1 | Esquema y escritura de `platform.lock.json` | `tooling/cli/src/generation/*`, `tooling/module-catalog/src/contract.ts` | — | Romper el esquema estricto | Unit: esquema, defaults, rechazo de inválidos | La app generada contiene lock válido; configs antiguas siguen validando |
| T6.2 | Línea base content-addressed | `tooling/cli/src/generation/files.ts` | T6.1 | Tamaño del repo | Unit: deduplicación, hashes estables | `.platform/baseline/` contiene exactamente los archivos generados |
| T6.3 | Clasificación de ownership | `base.ts`, manifiestos | T6.1 | Clasificar mal un archivo crítico | Unit: clases por ruta y origen | Todo archivo generado tiene clase; sin `undefined` |
| T6.4 | Compatibilidad con apps sin lock | `tooling/cli/src/*` | T6.1 | Bloquear apps existentes | Unit: app legacy → `doctor` informa "sin línea base" | `doctor` funciona sobre app antigua sin escribir |

Estado: **T6.1–T6.4 completadas**. T6.4 se cerró en F6.2 junto a `doctor` y `outdated`.

### F6.2 — Diagnóstico

| ID | Objetivo | Deps | Riesgos | Pruebas | Aceptación |
|---|---|---|---|---|---|
| T6.5 | Detección de app, validación de metadatos y verificación de hashes | F6.1 | Falsos positivos de "modificado" | Unit + integración | Detecta la app desde un subdirectorio; lista modificados exactos |
| T6.6 | `doctor` con salida humana y `--json` | T6.5 | — | Snapshot de salida | App limpia → 0; app corrupta → 1 con causa |
| T6.7 | `outdated` contra GitHub Packages | T6.5 | Auth del registry en CI | Unit con registry simulado | Distingue patch/minor/major; `--offline` no falla |

Estado: **T6.5–T6.7 completadas**. `saint333 doctor` y `saint333 outdated` verificados sobre una
app generada: app limpia sin avisos, archivo modificado y nuevo detectados, migración no declarada
detectada, paquetes al día frente a GitHub Packages y `--offline` sin consultar el registry.

### F6.3 — Comparación y plan

| ID | Objetivo | Deps | Riesgos | Pruebas | Aceptación |
|---|---|---|---|---|---|
| T6.8 | Materializar la versión destino (`git archive` del tag) | — | Tag inexistente | Integración con repo temporal | Sin tag → código 1 sin escribir |
| T6.9 | Árbol "theirs" en memoria con `planGeneration` | T6.8 | Divergencia con el generador real | Integración: mismo árbol que una generación limpia | Árbol idéntico al de una generación limpia |
| T6.10 | Clasificación de tres vías (10 casos) | T6.9 | Errores de clasificación | Unit exhaustivo por caso | Los 10 casos cubiertos y deterministas |
| T6.11 | `diff` (y `upgrade --dry-run/--check`) | T6.10 | — | Integración | Cero escrituras verificadas por hash del árbol |

Estado: **T6.8–T6.10 y `diff` de T6.11 completadas**. `upgrade --dry-run/--check` se cierra en F6.4
junto a `upgrade`: sus dos modos son la misma operación sin escribir, no tiene sentido duplicarla.
Verificado sobre una app generada: app intacta → «ya está al día»; `README.md` personalizado →
«conservar tus cambios»; archivo borrado → «conservar tus borrados»; archivo borrado y modificado en
el destino → conflicto; versión inexistente → código `1` sin escribir.

Hallazgo corregido en esta subfase: el generador copiaba el fin de línea del repositorio, de modo
que la línea base por hash dependía de `core.autocrlf` y el árbol destino de un tag no coincidía con
una generación limpia. Ahora todo el proyecto se escribe con LF.

### F6.4 — Aplicación segura

| ID | Objetivo | Deps | Riesgos | Pruebas | Aceptación |
|---|---|---|---|---|---|
| T6.12 | Staging, journal, backup, lock y escritura atómica | F6.3 | Actualización parcial | Integración con fallo inyectado | Fallo a mitad → árbol idéntico al inicial |
| T6.13 | `upgrade` aplica solo casos seguros; conflictos intactos | T6.12 | Pérdida de personalizaciones | Integración con archivos modificados | Archivos del desarrollador byte-idénticos |
| T6.14 | Actualización de `package.json`, lock e historial | T6.13 | Bump incorrecto | Integración | Versiones exactas; una línea de historial por operación |
| T6.15 | Migraciones: plan, backup, `migrate deploy`, validación posterior | T6.14 | Migración destructiva | Integración con PostgreSQL 17 | Sin backup no hay destructiva; fallo → código 5 |

Estado: **T6.12–T6.14 completadas; T6.15 implementada y verificada solo en su camino de fallo**.
`upgrade` aplica los casos seguros, deja los conflictos intactos con `*.platform-new` (código 3),
copia antes de escribir y restaura desde el journal si una escritura falla (código 2, cubierto con
un `write` inyectado), recalcula lock y línea base con el contenido real y anota una línea por
operación en `.platform/history.log`. Un salto de versión mayor exige `--allow-major` (código 4).
Verificado de extremo a extremo con una app `core` a la que se añade `products`: 35 archivos, config
y lock actualizados, `doctor` limpio y `diff` posterior en cero.

T6.15 verificada contra PostgreSQL 17 real (`postgres:17-alpine`, base `upgrade_verify`): tras
`upgrade --module=products`, las tres migraciones de la app actualizada se aplican limpias y la base
queda con 14 tablas. Se aplicó con el binario de Prisma del repositorio sobre el `schema.prisma` de
la app, no con `pnpm db:deploy` dentro de la app, porque ese script exige instalar sus dependencias.
El fallo de migración está probado aparte (código 5, copia conservada) con un runner inyectado.

### F6.5 — Módulos, CI y documentación

| ID | Objetivo | Deps | Riesgos | Pruebas | Aceptación |
|---|---|---|---|---|---|
| T6.16 | `--module` para añadir módulo; la retirada queda fuera de Fase 6 (§12) | F6.4 | Pérdida de datos al retirar | Integración | Añadir actualiza schema/migraciones/AppModule/navegación/seed; no existe ruta de retirada |
| T6.17 | Fixtures de apps antiguas (tarballs versionados) | F6.4 | Fixtures obsoletos | Script de regeneración desde tag | Fixtures reproducibles y pequeños |
| T6.18 | Job CI `upgrade-app` | T6.17 | Tiempo de CI | Workflow | Generar viejo → upgrade → typecheck/test/build/migrar |
| T6.19 | ADR 033–036, este plan y `docs/development/generated-apps.md` | Todo | Documentación desactualizada | Revisión | Docs coherentes con el código |
| T6.20 | E2E Playwright sobre una app generada y actualizada | T6.18 | Tiempo de CI | E2E | Login, navegación protegida y un listado por módulo en verde |

Estado: **T6.16 y T6.19 completadas; T6.18 escrito y sin ejecutar; T6.17 y T6.20 pendientes**.

- T6.16: `upgrade --module=<id>` añade módulos reutilizando el mismo merge de tres vías (schema,
  migraciones, `AppModule`, navegación, seed y `platform.config.json` salen de la generación del
  destino). No existe ruta de retirada, tal como fija ADR 036. Verificado con `core` → `core,products`.
- T6.19: ADR 033–036, este plan, `docs/development/commands.md` y
  `docs/development/generated-apps.md` describen el comportamiento real, los códigos de salida y
  las reglas de seguridad.
- T6.18: job `upgrade-app` en `.github/workflows/ci.yml` (etiqueta el commit, genera una app,
  comprueba `doctor` y `diff`, añade `products` con `upgrade` y verifica config, historial y copia).
  **No ejecutado**: requiere Actions.
- T6.17: los fixtures de aplicaciones antiguas quedan pendientes. Con el CLI repo-local y sin
  versiones publicadas no hay «app vieja» reproducible que empaquetar; se hará cuando exista la
  primera etiqueta de release, generando el fixture desde ella.
- T6.20: el E2E sobre una app actualizada sigue pendiente de un entorno con PostgreSQL, instalación
  y Playwright, igual que el resto de la verificación de navegador de la Fase 5.

**Orden:** F6.1 → F6.2 → F6.3 → F6.4 → F6.5. F6.1 y F6.2 son entregables por sí solos (una app
generada ya sale con metadatos y `doctor` funciona). F6.4 no empieza hasta que T6.10 esté verde.

## 10. Plan de pruebas

### 10.1 Unitarias

- Esquema de `platform.lock.json`: válido, inválido, campos desconocidos, `schemaVersion` futuro.
- Clasificación de ownership por ruta y origen.
- Los 10 casos de la tabla de decisión, incluidos los 4 de conflicto.
- Cálculo de hashes y deduplicación de la línea base.
- Comparación SemVer y reglas de `--allow-major`.
- Plan de migraciones: pendientes, ya aplicadas, deriva local.

### 10.2 Integración (PostgreSQL 17)

- Generar app con catálogo "viejo" (fixture) → upgrade → `migrate deploy` → `validateGeneratedProject`.
- App con archivo modificado por el desarrollador → upgrade → archivo intacto.
- App con archivo eliminado localmente y modificado por la plataforma → conflicto, nada escrito.
- Fallo inyectado a mitad de escritura → árbol restaurado desde el journal.
- Migración fallida → código 5, backup presente, app utilizable.
- Repetición de `upgrade` → idempotente (la segunda ejecución no cambia nada).
- Determinismo: dos ejecuciones del mismo plan producen el mismo resultado byte a byte.

### 10.3 Escenarios obligatorios

| # | Escenario | Resultado esperado |
|---|---|---|
| 1 | App antigua single-tenant | Detectada, actualizable, tenancy preservado |
| 2 | App antigua multi-tenant | Ídem, sin cambiar aislamiento |
| 3 | Módulos desactualizados | `outdated` los lista con riesgo |
| 4 | Paquetes compartidos desactualizados | Bump exacto, sin regenerar |
| 5 | Código personalizado | Nunca sobrescrito |
| 6 | Archivos modificados | Merge o conflicto, jamás pérdida |
| 7 | Archivos nuevos del desarrollador | Intactos; conflicto si la plataforma crea el mismo |
| 8 | Conflictos entre versiones | Código 3, `*.platform-new` para revisión |
| 9 | Migraciones pendientes | Plan mostrado, aplicadas solo con `--migrate` |
| 10 | Migraciones fallidas | Código 5, backup, instrucciones de recuperación |
| 11 | Dependencias incompatibles | Código 4, sin escribir |
| 12 | Metadatos inválidos | Código 1, mensaje accionable, sin escribir |

### 10.4 E2E

Playwright sobre una app generada y actualizada (T6.20): login, navegación protegida y un listado por
módulo. Cierra el pendiente de Fase 5.

## 11. Riesgos

| Riesgo | Impacto | Mitigación |
|---|---|---|
| Falsos conflictos por formato u orden | Fricción; el desarrollador pierde confianza | Merge por líneas con `git merge-file`; nunca reordenar archivos generados |
| `schema.prisma` con modelos propios | Conflictos en el archivo más crítico | Merge de tres vías + `verifyManifests`; documentar el bloque de modelos propios |
| Tamaño de la línea base | Repos más pesados | Deduplicación por hash; alternativa documentada (tags de git) |
| CLI repo-local (ADR 032) | Actualizar exige el repo en el tag | `git archive` del tag; error claro si falta |
| Auth de GitHub Packages en CI | `outdated` falla | `--offline` y token por entorno; nunca registrar el token |
| Migraciones destructivas por error | Pérdida de datos | Backup obligatorio + `--migrate` explícito + marcado `contract` |
| Deriva entre generador y actualizador | El plan no coincide con la realidad | Un solo motor (`planGeneration`); test de equivalencia en T6.9 |

## 12. Decisiones resueltas

Resueltas el 2026-12-09 con la opción recomendada. No queda ninguna decisión bloqueante para F6.1.

| # | Decisión | Resolución | Dónde queda registrada |
|---|---|---|---|
| 1 | Ubicación de metadatos | Tres artefactos: `platform.config.json` (declarativo), `platform.lock.json` (herramienta) y `.platform/` (línea base e historial). Se descarta el archivo único `developer-platform.json` | ADR 033, §4 |
| 2 | Línea base | Blobs content-addressed en `.platform/baseline/`, autocontenidos. Se descartan los tags de git como línea base | ADR 033, §4.3 |
| 3 | Nombre del bin | `saint333` para el ciclo de vida; `create-saint333-app` se mantiene sin cambios | §6 |
| 4 | Retirada de módulos | **Aplazada fuera de Fase 6.** Fase 6 solo añade módulos; retirar exige su propio ADR por el riesgo de pérdida de datos | §9 (T6.16) |
| 5 | Lockfile en apps generadas | No se genera durante la generación (sin instalación de red); lo crea el desarrollador y `doctor` advierte de su ausencia | §4.4 |
| 6 | E2E sobre apps generadas | Entra en Fase 6 como T6.20, dentro de F6.5 | §9, §10.4 |

## 13. Criterios de aceptación de la fase

1. Ningún escenario deja un archivo del desarrollador modificado o eliminado sin decisión explícita.
2. Toda actualización interrumpida deja el árbol en su estado inicial o en el final, nunca intermedio.
3. `--dry-run` no escribe ni un byte (verificado por hash del árbol).
4. Toda migración destructiva exige backup previo.
5. Los 12 escenarios de §10.3 pasan en CI.
6. `upgrade` repetido es idempotente y determinista.

## 14. Recomendación

La arquitectura está lista para implementarse: las seis decisiones de §12 están resueltas y los ADR
033–036 están aceptados. No requiere dependencias nuevas, no introduce servicios ni capas nuevas y
encaja en lo existente: el
actualizador consume `planGeneration`, `FileSet`, `validateGeneratedProject` y `verifyManifests`, y la
única pieza realmente nueva es el escritor incremental (staging + journal + backup).

El orden importa: **F6.1 y F6.2 primero**. Sin línea base ni metadatos, cualquier intento de
actualizar es una sobrescritura con pasos extra. Con ellos, `doctor` ya aporta valor y las apps
generadas desde ese momento nacen actualizables; las anteriores se tratan como "sin línea base" y
requieren una adopción explícita (`--adopt`), decisión de producto que conviene tomar antes de
escribir código.

No recomendado: parches propios versionados (duplican el merge), rollback automático de migraciones
(no existe y prometerlo es peligroso) y un segundo generador para actualizaciones (rompe la única
fuente de verdad).

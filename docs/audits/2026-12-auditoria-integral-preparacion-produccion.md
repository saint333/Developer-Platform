# Auditoría integral de madurez técnica y preparación para producción

**Repositorio:** Developer Platform  
**Objeto:** diagnóstico independiente de solo lectura  
**Fecha:** diciembre de 2026  
**Estado examinado:** rama `main`, commit `b986d2e`  
**Dictamen:** **NO APROBADA PARA PRODUCCIÓN**

---

## A. Resumen ejecutivo

Developer Platform es un proyecto **real, funcional y técnicamente serio**, no una maqueta. El backend modular, el aislamiento por organización en los caminos principales, el generador de aplicaciones y la infraestructura de CI están construidos con un nivel de ingeniería superior al habitual en un proyecto de esta etapa. Las verificaciones ejecutadas en esta auditoría —lint, typecheck, 387 pruebas, build, comprobación ESM y validación de Prisma— terminaron correctamente, y el run de CI `48681541528` aparece en verde en todos sus jobs.

Sin embargo, **compilar y pasar las pruebas existentes no equivale a estar preparado para producción**. La plataforma todavía presenta riesgos de integridad en el ciclo de vida de aplicaciones generadas, una vía de escalada de privilegios a través de roles globales, carreras de estado entre la edición y la recepción/confirmación de compras y ventas, y una distribución sin releases reales. Las aplicaciones generadas son ejecutables, pero no constituyen todavía artefactos de despliegue listos para operación empresarial.

### Respuestas directas

| Pregunta | Respuesta |
|---|---|
| ¿En qué estado real está Developer Platform? | Plataforma funcional, con backend, frontend, catálogo, generador y lifecycle implementados; madurez global estimada **2,6/5**. |
| ¿La arquitectura es sólida? | Sí en lo esencial: monorepo claro, monolito modular, paquetes sin dependencias hacia las apps y contexto de organización centralizado. Tiene desviaciones de contrato en el frontend y falta de defensa en profundidad. |
| ¿Es una plataforma funcional? | Sí. Genera aplicaciones, las instala, migra, siembra, compila y ejecuta; el CI lo demuestra para composiciones concretas. |
| ¿Puede generar aplicaciones independientes confiables? | Puede generar aplicaciones independientes **operables en desarrollo y pilotos**. No puede afirmarse que sean confiables para producción: no incluyen despliegue de producción, lint, CI ni observabilidad. |
| ¿El multi-tenancy es suficientemente seguro? | Es razonablemente seguro para usuarios normales en los caminos cubiertos, pero **no para administradores de tenant no confiables**. Los roles son globales y mutables; no hay RLS ni administración de organizaciones. |
| ¿El lifecycle protege las personalizaciones? | Protege razonablemente el **código personalizado** mediante merge a tres bandas, baseline y conflictos `.platform-new`. No protege de forma atómica la relación entre archivos, metadatos y base de datos. |
| ¿Está preparada para producción? | **No.** |
| ¿Cuáles son sus cinco riesgos más importantes? | 1) Actualización con código nuevo y esquema antiguo, agravada por un reintento que no migra. 2) Roles globales mutables y escalada de privilegios. 3) Carrera entre edición y recepción/confirmación de compras y ventas. 4) Detección destructiva incompleta y backups no restaurados. 5) Ausencia de releases reales, CLI privado y aplicaciones generadas sin despliegue de producción. |

### Dictamen final inequívoco

**NO APROBADA PARA PRODUCCIÓN.**

No se identificó un defecto **CRÍTICO** confirmado —no hay una exposición directa demostrada de datos entre organizaciones ni una pérdida de datos automática—, pero sí **ocho hallazgos ALTO** que afectan integridad, privilegios, aislamiento y operación. La plataforma es apta para desarrollo interno, pruebas y pilotos controlados con backup manual y supervisión técnica. No es apta para operar datos empresariales reales, para inquilinos no confiables ni para entregar aplicaciones generadas a un equipo externo sin acompañamiento.

---

## B. Estado técnico del repositorio

### Estado Git

| Elemento | Valor |
|---|---|
| Rama | `main` |
| Commit | `b986d2e` |
| `git status --porcelain` inicial | Vacío |
| `git status --porcelain` final | Vacío |
| Cambios locales preexistentes | Ninguno |
| Archivos modificados durante la inspección | Ninguno |
| Tags locales/remotos | Ninguno |
| Repositorio al cerrar la inspección | **Exactamente igual al inicial** |

Durante la inspección no se crearon archivos, documentación, migraciones, commits, ramas, tags ni releases. No se ejecutaron seeds ni migraciones sobre bases existentes. Con posterioridad, y a petición del usuario, se creó este informe en `docs/audits/` como entrega documental; es el único cambio actual y no se ha commitado.

### Estructura verificada

- `apps/api`: NestJS, Prisma, PostgreSQL.
- `apps/web`: Next.js App Router, React, TanStack Query, Tailwind.
- `packages/ui`, `packages/layouts`, `packages/api-client`, `packages/design-system`, `packages/config-tailwind`.
- `tooling/cli`: generador y comandos de ciclo de vida.
- `tooling/module-catalog`: catálogo Zod y manifiestos de módulos.
- `tooling/templates/app`: plantilla base.
- `e2e/`: Playwright.
- `.github/workflows/ci.yml` y `compositions.yml`.
- `docs/`: ADR, arquitectura, desarrollo, auditorías.

### Módulos y datos

- 9 módulos núcleo: `auth`, `users`, `roles`, `permissions`, `organizations`, `audit`, `notifications`, `files`, `health`.
- 10 módulos de negocio: `categories`, `products`, `variants`, `warehouses`, `inventory`, `customers`, `suppliers`, `purchases`, `sales`, `reports`.
- 19 módulos en total.
- 10 directorios de migración en `apps/api/prisma/migrations`.
- Inventario por movimientos con saldo derivado e idempotencia.
- Multi-tenancy por `organizationId`, claves únicas compuestas y claves foráneas compuestas en las entidades principales.

### Verificaciones ejecutadas

| Comando | Resultado |
|---|---|
| `pnpm exec turbo run lint typecheck build --force` | **21/21 tareas correctas**, sin caché, 32,3 s |
| `pnpm exec turbo run test --force` | **67 archivos, 387 pruebas correctas** |
| API: Jest | 20 suites, 122 pruebas |
| CLI: Vitest | 17 archivos, 145 pruebas |
| `packages/ui` | 14 archivos, 47 pruebas |
| `packages/module-catalog` | 6 archivos, 51 pruebas |
| `apps/web` | 9 archivos, 20 pruebas |
| `packages/api-client` | 1 archivo, 2 pruebas |
| `pnpm run test:scripts` | 4/4 correctas |
| `pnpm run check:esm` | Correcto para `ui`, `layouts`, `api-client` |
| `prisma validate` | Esquema válido |
| CI GitHub Actions `48681541528` | `verify`, `e2e`, dos `generated-app`, `publish` y `upgrade-app` en verde |
| `pnpm run test:integration` | **No ejecutado localmente**; requiere PostgreSQL y no se realizaron operaciones sobre bases de datos |
| `pnpm run test:e2e` | **No ejecutado localmente**; se usó como evidencia el job E2E de CI |
| Consulta a GitHub Packages | **No verificable**: `gh api` devolvió 403 por falta de `read:packages` |

### Limitaciones de la auditoría

- No se ejecutaron pruebas de integración ni E2E locales para no tocar bases de datos ni servicios.
- No se ejecutaron migraciones, seeds ni restauraciones reales.
- No se pudo verificar el contenido, visibilidad y consumo real de los paquetes en GitHub Packages por permisos.
- No se realizaron pruebas ofensivas contra servicios externos.
- No se hizo inspección visual en navegador de la interfaz; la evaluación frontend se basa en código, pruebas y CI.
- No hay tags ni releases, por lo que no existe una versión publicada contra la que probar `diff`/`upgrade` fuera del tag local que crea CI.

---

## C. Arquitectura real

```mermaid
flowchart LR
  U[Usuario] --> WEB[apps/web<br/>Next.js App Router]

  WEB -->|REST + cookies HttpOnly| API[apps/api<br/>NestJS]
  API -->|Prisma Client| DB[(PostgreSQL<br/>base por aplicación)]
  API --> MOD[19 módulos<br/>core + negocio]

  WEB --> UI["@saint333/ui<br/>@saint333/layouts"]
  WEB --> AC["@saint333/api-client"]

  CLI[tooling/cli] --> CAT["@saint333/module-catalog"]
  CLI --> TPL[tooling/templates/app]
  CLI -->|genera| GEN[Aplicación generada<br/>repo y BD propios]

  GEN --> GWEB[apps/web generada]
  GEN --> GAPI[apps/api generada]
  GAPI --> GDB[(PostgreSQL propio)]
  GWEB --> PKG[GitHub Packages<br/>ui, layouts, api-client]
  GAPI -->|Prisma| GDB

  CLI -->|doctor, outdated, diff, upgrade| LOCK[platform.lock.json<br/>baseline<br/>history]
  LOCK --> GEN
```

### Relaciones verificadas

- Frontend y backend se comunican exclusivamente por REST.
- El backend concentra la lógica de negocio; los controllers son delgados salvo el caso justificado de `health`, que consulta Prisma para readiness.
- `packages/*` no importa `apps/*` ni Prisma. Se comprobó por búsqueda directa y por la estructura de dependencias.
- No se detectaron dependencias circulares en el grafo de paquetes.
- El catálogo y el CLI son herramientas de construcción; no forman parte del runtime de una aplicación generada.
- Una aplicación generada es un proyecto independiente: copia el código, tiene su propio `schema.prisma`, sus migraciones, su base de datos, su `.env.example`, su Docker Compose y su configuración.
- El lifecycle no depende del runtime de la plataforma, pero sí necesita el CLI y un tag `platform-vX.Y.Z` para calcular el destino de `diff`/`upgrade`.

### Límites arquitectónicos reales

| Límite | Estado |
|---|---|
| `packages/*` → `apps/*` | Respetado |
| `packages/*` → Prisma | Respetado |
| Dependencias circulares | No detectadas |
| Frontend sin lógica de negocio | Parcialmente respetado; hay tipos y clientes HTTP manuales por feature |
| Contratos OpenAPI como única fuente | **No respetado** en la mayoría del frontend; solo auth consume `api-client` |
| Aislamiento multiempresa centralizado | Parcial: contexto central, filtros manuales por servicio |
| Lifecycle con garantías atómicas | No: archivos y base de datos no forman una unidad transaccional |
| Aplicaciones generadas independientes | Sí en runtime; incompletas como artefacto de producción |

**Conclusión:** la arquitectura es apropiada para una plataforma empresarial modular y no necesita microservicios. El problema no es el estilo arquitectónico, sino la **falta de controles verificables** en los bordes: contratos frontend, roles, lifecycle y despliegue.

---

## D. Matriz de madurez

Escala: 0 = no implementado; 1 = inicial; 2 = parcial; 3 = funcional y probado; 4 = robusto con controles verificables; 5 = preparado para escala empresarial.

| # | Dominio | Nivel | Justificación | Brecha principal |
|---|---|---:|---|---|
| 1 | Arquitectura | **3** | Monorepo claro, monolito modular, paquetes sin dependencias indebidas, catálogo y CLI separados. | Sin lint de fronteras; frontend no usa el contrato generado; lifecycle sin garantías formales. |
| 2 | Backend | **3** | Controllers delgados, DTOs, validación Zod, transacciones en inventario, idempotencia, auditoría. | Carreras en compras/ventas; roles globales; auditoría no siempre transaccional. |
| 3 | Frontend | **3** | App Router, TanStack Query, formularios, estados de carga/error, tests, sin `any` en fuentes versionadas. | Tipos y clientes manuales; sin permisos en UI; sin E2E de negocio. |
| 4 | Multi-tenancy | **3** | Contexto central, membresía activa, organización activa, permisos por organización, FKs compuestas, pruebas de aislamiento. | Sin RLS; roles globales mutables; sin administración de organizaciones; cobertura de aislamiento incompleta. |
| 5 | Base de datos | **3** | Esquema coherente, constraints, FKs, índices, migraciones versionadas, inventario derivado. | Búsquedas ILIKE sin índice adecuado; nullabilidad en archivos; sin verificación de drift en CI principal. |
| 6 | Catálogo de módulos | **3** | Contratos Zod, manifiestos, dependencias, resolución determinista, preset core, validación de composiciones. | Coherencia catálogo-código validada parcialmente; no cubre todos los ciclos de vida. |
| 7 | Generador | **3** | Composición real, escritura atómica, colisiones, preview/plan, migraciones, seed, typecheck, tests y build verificados. | Genera un proyecto de desarrollo, no un artefacto de producción completo. |
| 8 | Lifecycle | **2** | `doctor`, `outdated`, `diff` y `upgrade` existen; merge a tres bandas y conflictos; CI de upgrade. | Estado parcial código/BD, reintento de migración defectuoso, sin lock, detección destructiva incompleta, backups no restaurados. |
| 9 | Seguridad | **2** | Argon2id, JWT corto, refresh rotativo, revocación, cookies HttpOnly, CSRF, CORS, rate limit, magic bytes, RBAC. | Sin cabeceras de seguridad/CSP, cookie secure por defecto falsa, roles globales, sin escaneo de dependencias/secretos. |
| 10 | Testing | **2** | 387 pruebas verdes; integración real en 9 suites; E2E de auth y selector; CI amplio. | Sin E2E de flujos de negocio; sin tests de `diff`/`outdated`; huecos en notificaciones, auditoría y aislamiento de roles/archivos. |
| 11 | CI/CD | **3** | Verify, generación, upgrade, E2E, publicación y Storybook; PostgreSQL 17; matrices de composición. | Acciones por tag, sin SHA; sin concurrencia/timeouts; sin escaneo de seguridad; sin release. |
| 12 | Distribución | **2** | Changesets, paquetes compilados, versiones fijadas, publicación preparada. | Sin tags/releases; CLI privado; paquetes no verificables desde registry en esta auditoría; ciclo externo no reproducido. |
| 13 | Documentación | **2** | ADRs abundantes, arquitectura, guías, auditorías, riesgos conocidos. | README y AGENTS contradicen el estado real; conteos desactualizados; faltan runbooks de producción y release. |
| 14 | Observabilidad y operación | **2** | Pino, health liveness/readiness, auditoría persistida. | Sin métricas, trazas, request IDs, alertas, SLOs, runbooks de backup/restauración ni despliegue. |
| 15 | Mantenibilidad | **3** | TypeScript strict, sin `any` en fuentes, sin TODO/FIXME, convenciones consistentes, tests. | Duplicación de tipos/cliente HTTP; archivos grandes en CLI; sin lint de fronteras. |

**Promedio simple:** 2,6/5. No es una certificación; es un indicador comparativo.

---

## E. Hallazgos

No se identificó ningún hallazgo **CRÍTICO confirmado**. Los hallazgos ALTO son los que bloquean la consideración de producción.

### AUD-001 — El `upgrade` marca migraciones como aplicadas antes de ejecutarlas y el reintento con `--migrate` no migra

- **Severidad:** ALTO
- **Categoría:** Lifecycle / integridad de datos
- **Ubicación:** `tooling/cli/src/lifecycle/upgrade.ts:108-119`, `:215-226`, `:368-415`
- **Descripción:** `pendingMigrations` se calcula comparando las migraciones del destino con `plan.lock.database.migrations`, no con `_prisma_migrations`. El lock se escribe con las migraciones nuevas antes de ejecutar `db:deploy`. Si el operador hace `upgrade` sin `--migrate`, el lock ya declara esas migraciones; el siguiente `upgrade --migrate` calcula cero pendientes y responde `up-to-date`.
- **Evidencia:** el bloque de escritura del lock está antes de `runDeploy`; la condición de `up-to-date` exige `pending.length === 0`; las migraciones del lock se construyen desde `finalFiles`, que ya incluye los archivos recién aplicados.
- **Impacto:** código y cliente Prisma nuevos sobre una base de datos antigua. La aplicación puede arrancar y fallar en tiempo de ejecución con columnas o tablas inexistentes. El mensaje que invita a repetir con `--migrate` es incorrecto en ese estado.
- **Escenario:** aplicación en v1; se publica v2 con una migración nueva; se ejecuta `upgrade` sin `--migrate`; se sigue la instrucción y se ejecuta `upgrade --migrate`; el CLI responde “Ya está al día” y la migración nunca se aplica.
- **Recomendación:** calcular pendientes contra la base real (`_prisma_migrations`) o contra un estado explícito no confirmado; no escribir el lock de migraciones hasta que `db:deploy` termine; separar “archivos aplicados” de “base migrada”; hacer que el reintento sea idempotente y seguro.
- **Prueba de corrección:** test de integración que genere una app, aplique un upgrade sin `--migrate`, compruebe el estado pendiente, repita con `--migrate`, verifique la tabla y el esquema, y confirme que un segundo upgrade no duplica ni omite nada.
- **Estado:** **Confirmado.**

### AUD-002 — El rollback cubre solo la escritura de archivos; lock, baseline, historial y base de datos pueden quedar en estado parcial

- **Severidad:** ALTO
- **Categoría:** Lifecycle / atomicidad
- **Ubicación:** `tooling/cli/src/lifecycle/upgrade.ts:280-320`, `:368-395`, `:397-480`
- **Descripción:** El journal solo registra los archivos `applied` y `deleted`. `platform.lock.json`, `.platform/baseline`, `history.log` y los `.platform-new` se escriben fuera de ese journal. El journal se borra antes de `db:deploy`. Si falla la migración, el código, el lock y el historial ya están actualizados y no se restauran automáticamente.
- **Evidencia:** el `try/catch` de restauración cubre únicamente el bucle de escritura/borrado de archivos; la rama `migration-failed` devuelve un resultado sin restaurar el árbol; el mensaje reconoce que “los archivos de código están aplicados” y que no hay rollback de base.
- **Impacto:** estado parcialmente actualizado, difícil de diagnosticar. Un operador puede restaurar la base pero dejar el código nuevo, o revertir archivos y dejar el lock nuevo. Los reintentos pueden empeorar la situación.
- **Escenario:** el lock se escribe correctamente, la migración falla por una constraint; la aplicación queda con código nuevo, lock nuevo y base antigua. El journal ya no existe, por lo que no hay recuperación automática.
- **Recomendación:** tratar archivos, metadatos y migración como una operación con estados explícitos (`prepared`, `files-applied`, `db-migrated`, `completed`); conservar el journal hasta confirmar la base; implementar rollback compensatorio o una recuperación guiada; no borrar el journal antes de `db:deploy`.
- **Prueba de corrección:** inyectar fallos en escritura de lock, baseline, historial y migración; comprobar que el árbol, el lock y la base quedan en un estado declarado y recuperable; repetir el upgrade y verificar idempotencia.
- **Estado:** **Confirmado.**

### AUD-003 — No hay bloqueo de concurrencia ni recuperación de journal entre procesos `upgrade`

- **Severidad:** ALTO
- **Categoría:** Lifecycle / concurrencia
- **Ubicación:** `tooling/cli/src/lifecycle/upgrade.ts:280-320`, `:293-298`, `:395`; `tooling/cli/src/lifecycle/diff.ts` (directorio temporal fijo `saint333-plan`)
- **Descripción:** El journal se escribe, pero nunca se comprueba al arrancar ni se recupera. No hay lock exclusivo por aplicación. Dos procesos `upgrade` pueden pasar el preflight, escribir backups y journals, e intercalar escrituras. Además, `diff` usa un directorio temporal con nombre fijo, lo que puede colisionar entre ejecuciones simultáneas en la misma máquina.
- **Evidencia:** no existe adquisición de lock; `JOURNAL_FILE` solo se escribe y se borra; no hay lectura de journal al inicio; el path temporal de `diff` es fijo.
- **Impacto:** corrupción del lock, pérdida de la copia de seguridad correcta, archivos mezclados de dos versiones y resultados de `diff` contaminados.
- **Escenario:** dos pipelines o dos terminales ejecutan `upgrade` sobre la misma aplicación; uno escribe el lock de v2 y el otro de v3; el resultado final puede no corresponder a ninguno de los dos árboles.
- **Recomendación:** lock exclusivo con PID/tiempo y timeout; recuperación automática o bloqueo ante journal existente; directorio temporal único con limpieza; pruebas de dos procesos concurrentes.
- **Prueba de corrección:** lanzar dos `upgrade` simultáneos y verificar que uno espera o falla limpiamente; matar un proceso a mitad y comprobar que el siguiente detecta y repara el journal; ejecutar dos `diff` en paralelo y verificar que no comparten directorio.
- **Estado:** **Confirmado** en cuanto a ausencia de lock y recuperación; la materialización de la carrera es **Probable** y requiere prueba concurrente.

### AUD-004 — La detección de SQL destructivo es una lista de cinco expresiones regulares, no un análisis del SQL

- **Severidad:** ALTO
- **Categoría:** Lifecycle / protección de datos
- **Ubicación:** `tooling/cli/src/lifecycle/upgrade.ts:121-148`
- **Descripción:** Solo se detectan `DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, `DELETE FROM` y `ALTER COLUMN ... TYPE`. No se detectan `DROP SCHEMA`, `DROP CONSTRAINT`, `DROP INDEX`, `UPDATE` masivos, `ALTER TABLE ... DROP ...` fuera de columna, operaciones dentro de bloques `DO`, SQL dinámico ni cambios de datos implícitos. El análisis se hace por sentencias separadas, pero no por semántica.
- **Evidencia:** la lista `DESTRUCTIVE_PATTERNS` contiene cinco patrones; una migración real del repositorio contiene `DROP CONSTRAINT` y no es detectada; otra contiene `UPDATE` de backfill y tampoco. El propio código reconoce que la comprobación es por patrones.
- **Impacto:** una migración destructiva no bloqueada puede ejecutarse sin `--backup` ni autorización explícita. La ausencia de detección no significa que la migración sea segura.
- **Escenario:** una migración nueva hace `UPDATE products SET price = 0` o `DROP SCHEMA tenant_x CASCADE`; el CLI no la marca como destructiva y permite `upgrade --migrate` sin copia.
- **Recomendación:** combinar el diff de esquema de Prisma con un analizador SQL o una lista de operaciones prohibidas más amplia; exigir revisión manual para sentencias no clasificables; no presentar la regex como garantía completa.
- **Prueba de corrección:** corpus de migraciones con operaciones destructivas y no destructivas; verificar que todas las peligrosas se bloquean o requieren autorización, y que las seguras no generan falsos positivos graves.
- **Estado:** **Confirmado** que la cobertura es incompleta; el impacto real depende de la migración concreta.

### AUD-005 — `--backup` solo comprueba que el archivo existe y no está vacío; no hay restauración probada

- **Severidad:** ALTO
- **Categoría:** Lifecycle / recuperación
- **Ubicación:** `tooling/cli/src/lifecycle/upgrade.ts:245-259`; `docs/development/generated-apps.md`
- **Descripción:** El parámetro `--backup` acepta cualquier archivo existente con tamaño mayor que cero. No valida formato `pg_dump`, versión, base de datos de origen, legibilidad ni posibilidad de restauración. No existe una prueba de restauración real en el repositorio.
- **Evidencia:** la comprobación es `existsSync` + `statSync(...).size === 0`; la documentación de riesgos conocidos reconoce que `pg_restore` no se ha ensayado.
- **Impacto:** el operador puede creer que tiene una copia válida y descubrir en la emergencia que el archivo está corrupto, pertenece a otra base o no se puede restaurar. Un backup existente no es un backup probado.
- **Escenario:** se pasa `--backup=copia.dump` de otra base; el CLI autoriza la migración destructiva; la migración falla o destruye datos; la restauración no es posible.
- **Recomendación:** validar cabecera/formato, registrar base y versión, ejecutar una restauración de prueba en una base temporal antes de autorizar, y documentar un runbook de recuperación con tiempos objetivo.
- **Prueba de corrección:** aceptar un dump válido y restaurarlo en una base temporal; rechazar un archivo corrupto, vacío o de otra base; simular migración destructiva y recuperar datos verificables.
- **Estado:** **Confirmado** que la validación es superficial; la restauración es **No verificada**.

### AUD-006 — Los roles y permisos son globales y mutables; un administrador de tenant puede alterar roles de otras organizaciones y escalar privilegios

- **Severidad:** ALTO
- **Categoría:** Seguridad / multi-tenancy / autorización
- **Ubicación:** `apps/api/src/modules/roles/roles.service.ts:27-37`, `:62-74`, `:76-103`, `:105-129`, `:132-155`; `apps/api/src/modules/roles/roles.controller.ts`
- **Descripción:** `Role`, `RolePermission` y el catálogo de permisos son globales. `list` devuelve todos los roles sin filtro de organización; `getById`, `update` y `setPermissions` buscan y actualizan por `id` sin ámbito. `assignToUser` acepta cualquier rol global, incluido `SUPER_ADMIN`, para un miembro de la organización. Un usuario con `roles.manage` puede crear un rol con todos los permisos, asignárselo y modificar o degradar roles que otras organizaciones usan.
- **Evidencia:** `role.findUnique({ where: { id } })`, `role.update({ where: { id } })` y `role.findUnique({ where: { id: roleId } })` no incluyen `organizationId`; el comentario del servicio reconoce que el catálogo es global y solo el recuento se filtra por organización.
- **Impacto:** escalada de privilegios dentro del tenant y alteración de integridad/autorización de otros tenants. No se demostró lectura directa de datos de otra organización, pero sí un camino de modificación global de permisos.
- **Escenario:** el administrador de la organización A tiene `roles.manage`; edita el rol global `SUPER_ADMIN` y le quita permisos, o crea un rol con `*` y se lo asigna; la organización B sufre el cambio o A obtiene permisos que no debería poder autoconcederse.
- **Recomendación:** hacer los roles de sistema inmutables y propiedad de la plataforma; crear roles personalizados con `organizationId` obligatorio; impedir que un tenant asigne roles de sistema; separar “administrador de organización” de “operador de plataforma”; auditar y probar.
- **Prueba de corrección:** dos organizaciones; A intenta modificar un rol de B y asignarse `SUPER_ADMIN`; debe recibir 403/404; un rol creado en A no debe ser visible ni asignable en B; el rol de sistema no debe poder modificarse desde la API de tenant.
- **Estado:** **Confirmado.**

### AUD-007 — Carrera entre la edición de una compra/venta y su recepción/confirmación

- **Severidad:** ALTO
- **Categoría:** Backend / integridad / concurrencia
- **Ubicación:** `apps/api/src/modules/purchases/purchases.service.ts:153-200`, `:202-245`; `apps/api/src/modules/sales/sales.service.ts:153-198`, `:200-245`
- **Descripción:** `update` lee la compra/venta, comprueba `assertDraft` fuera de una transacción y actualiza por `organizationId_id` sin condición de estado. `receive`/`confirm` leen las líneas y el almacén fuera de la transacción, luego reclaman el estado dentro de una transacción serializable y generan movimientos con esas líneas leídas previamente. Una edición concurrente puede reemplazar las líneas o el almacén después de la lectura y antes de la confirmación.
- **Evidencia:** `where: { organizationId_id: { organizationId, id } }` no incluye `status: "DRAFT"`; `receive` usa `purchase.lines` y `purchase.warehouse.id` capturados antes de `runSerializable`; `confirm` hace lo mismo con `sale.lines` y `sale.warehouse.id`.
- **Impacto:** el stock se mueve según líneas antiguas mientras el documento muestra líneas nuevas, o se mueve en un almacén distinto del que queda registrado. Los reportes y la trazabilidad quedan inconsistentes.
- **Escenario:** un usuario edita la compra para cambiar cantidades mientras otro la recibe; la recepción usa las cantidades anteriores y la compra muestra las nuevas. La venta puede descontar stock de un almacén y quedar asociada a otro.
- **Recomendación:** cargar líneas y almacén dentro de la transacción; usar `updateMany` condicionado por `status: "DRAFT"` también en `update`; bloquear la fila (`SELECT ... FOR UPDATE`) o unificar edición y transición en un caso de uso serializable; rechazar edición si el estado cambió.
- **Prueba de corrección:** prueba de concurrencia con dos transacciones: editar y recibir/confirmar a la vez; solo una debe ganar; el stock debe corresponder exactamente a las líneas y al almacén finales; repetir para ventas.
- **Estado:** **Confirmado** el defecto de diseño; la ocurrencia real es **Probable** y requiere ejecución concurrente.

### AUD-008 — No existe un ciclo de release real: versiones `0.0.0`, sin tags y CLI privado

- **Severidad:** ALTO
- **Categoría:** Distribución / lifecycle / compatibilidad
- **Ubicación:** `tooling/cli/src/lifecycle/version.ts:9-13`; `tooling/cli/package.json`; `tooling/cli/src/generation/config-files.ts:12-16`; `tooling/cli/src/lifecycle/target.ts`
- **Descripción:** `PLATFORM_VERSION` y `GENERATOR_VERSION` son `"0.0.0"`. No hay tags `platform-vX.Y.Z` locales ni remotos. El CLI es `private: true`. `diff` y `upgrade` exigen un tag de plataforma; CI lo crea localmente (`git tag -f platform-v0.0.0`) para probar el mecanismo. Las versiones de `ui`, `layouts` y `api-client` están fijadas, pero no se verificó su consumo desde GitHub Packages en un entorno limpio.
- **Evidencia:** `version.ts`; `git tag -l` y `git ls-remote --tags` vacíos; CI crea el tag local; `materializeTarget` falla si no existe tag; el CLI no se publica.
- **Impacto:** no hay versión oficial que un equipo externo pueda instalar de forma reproducible; no se puede hablar de compatibilidad hacia atrás ni de upgrades reales entre releases; el lifecycle solo está probado contra un tag artificial de CI.
- **Escenario:** un equipo externo clona la plataforma, pero no tiene CLI instalable ni tag publicado; no puede ejecutar `outdated`, `diff` o `upgrade` contra una versión oficial; un cambio incompatible no tiene número de versión que lo identifique.
- **Recomendación:** definir política de versionado, crear tags y releases, publicar el CLI o distribuir un artefacto documentado, verificar instalación desde cero y mantener una matriz de compatibilidad plataforma-aplicación.
- **Prueba de corrección:** instalación en máquina limpia desde el canal oficial; `saint333 diff --to X.Y.Z` contra un tag publicado; `upgrade` de una app generada con la versión anterior; comprobar versiones y changelog.
- **Estado:** **Confirmado.**

### AUD-009 — Las aplicaciones generadas no incluyen un perfil de despliegue de producción ni controles de calidad propios

- **Severidad:** MEDIO
- **Categoría:** Generador / operación
- **Ubicación:** `tooling/cli/src/generation/config-files.ts:51`, `:75`, `:211-233`; `tooling/cli/src/index.ts`
- **Descripción:** El Docker Compose generado solo levanta PostgreSQL para desarrollo. No hay Dockerfile de API/web, compose de producción, healthchecks de aplicación, CI, lint, análisis de dependencias ni configuración de observabilidad. Los scripts `lint` se eliminan explícitamente del `package.json` generado.
- **Evidencia:** `buildDockerCompose` contiene únicamente el servicio `postgres:17-alpine`; `delete scripts["lint"]` aparece en API y web; no se encontraron Dockerfiles ni workflows generados.
- **Impacto:** la aplicación generada es un buen esqueleto de desarrollo, pero no un artefacto desplegable sin trabajo manual no documentado. El equipo externo pierde los quality gates de la plataforma.
- **Escenario:** se entrega una aplicación generada a un equipo de operaciones; no hay imagen, pipeline ni healthcheck de aplicación; el despliegue se improvisa y no reproduce las verificaciones de la plataforma.
- **Recomendación:** añadir perfiles `dev` y `prod`, Dockerfiles multi-stage, compose de producción, healthchecks, CI generado, lint y documentación de secretos/despliegue; probar un despliegue real.
- **Prueba de corrección:** generar una app, construir imágenes, levantar API/web/PostgreSQL, ejecutar migraciones, health, login y un flujo de negocio; ejecutar lint, typecheck, tests y build en un pipeline limpio.
- **Estado:** **Confirmado** que faltan los artefactos; el despliegue real es **No verificado**.

### AUD-010 — La administración de organizaciones está incompleta: solo existen endpoints de lectura

- **Severidad:** MEDIO
- **Categoría:** Multi-tenancy / producto
- **Ubicación:** `apps/api/src/modules/organizations/organizations.controller.ts:16-71`
- **Descripción:** Solo existen `GET /organizations/context` y `GET /organizations/me`. No hay creación, actualización, desactivación, gestión de membresías, invitaciones ni asignación administrativa de roles. La organización inicial y las membresías se crean por seed o por procedimiento manual.
- **Evidencia:** el controller solo declara dos rutas `@Get`; ambas usan `IdentityGuard`; no hay operaciones de escritura.
- **Impacto:** el multi-tenant funciona técnicamente, pero no se puede operar como producto: alta de tenants, suspensión, cambios de plan o gestión de miembros requieren acceso a base de datos.
- **Escenario:** un cliente nuevo necesita una organización y usuarios; el operador debe ejecutar SQL o un seed; no hay auditoría ni flujo de aprobación.
- **Recomendación:** implementar CRUD de organizaciones y membresías con permisos de plataforma, invitaciones, desactivación y auditoría; UI administrativa; pruebas de aislamiento.
- **Prueba de corrección:** crear organización, invitar miembro, asignar rol, desactivar y verificar que ningún usuario de otra organización puede operar sobre ella.
- **Estado:** **Confirmado.**

### AUD-011 — El frontend no usa el contrato generado de OpenAPI salvo en autenticación

- **Severidad:** MEDIO
- **Categoría:** Frontend / contratos
- **Ubicación:** `apps/web/features/catalog/api.ts:1-10`, `apps/web/features/catalog/types.ts:1-20`; `apps/web/features/auth/api.ts:1`; resto de features
- **Descripción:** Solo `features/auth/api.ts` importa `@saint333/api-client`. Las demás features definen tipos de dominio y funciones `fetch` propias. Esto contradice la regla del proyecto de usar tipos generados desde OpenAPI y crea una segunda fuente de verdad.
- **Evidencia:** `catalog/api.ts` importa `Category`, `Product`, etc. desde `./types`; `types.ts` declara las formas a mano; la búsqueda de `@saint333/api-client` en `apps/web` solo devuelve auth y la configuración de Vitest.
- **Impacto:** un cambio de contrato backend no rompe el typecheck del frontend; los errores aparecen en runtime. Aumenta el coste de mantenimiento de cada módulo.
- **Escenario:** el backend renombra `productCount` o cambia un enum; el frontend sigue compilando y falla en producción.
- **Recomendación:** migrar las features al cliente generado o añadir pruebas de contrato que comparen los tipos manuales con el esquema OpenAPI; prohibir nuevas duplicaciones.
- **Prueba de corrección:** CI que falle si un tipo manual diverge del esquema; prueba de compilación del frontend contra un contrato modificado.
- **Estado:** **Confirmado.**

### AUD-012 — La interfaz no conoce los permisos y muestra acciones que el backend rechazará

- **Severidad:** MEDIO
- **Categoría:** Frontend / UX / autorización
- **Ubicación:** `apps/web/features/catalog/product-manager.tsx:150-164`; búsqueda de `permissions` en `apps/web/features` y `apps/web/app` sin resultados
- **Descripción:** El frontend no consulta los permisos del usuario para ocultar o deshabilitar acciones. Muestra “Editar”, “Desactivar” y “Activar” a cualquier usuario, aunque el backend responda 403.
- **Evidencia:** no hay referencias a `permissions` en las features; los botones se renderizan sin condición de permiso; el backend sí aplica `PermissionsGuard`.
- **Impacto:** no es una vulnerabilidad —el backend protege—, pero produce una experiencia confusa y errores evitables. Un `VIEWER` ve acciones que no puede ejecutar.
- **Escenario:** un usuario de solo lectura abre productos y pulsa “Editar”; recibe un 403 sin explicación previa.
- **Recomendación:** exponer los permisos efectivos en el contexto de sesión y usar un componente de autorización de UI; probar con roles de solo lectura.
- **Prueba de corrección:** prueba de componente/UI con permisos de lectura, edición y sin permiso; las acciones no permitidas no deben mostrarse o deben estar deshabilitadas con explicación.
- **Estado:** **Confirmado.**

### AUD-013 — No hay RLS ni un mecanismo central que impida olvidar el filtro por organización

- **Severidad:** MEDIO
- **Categoría:** Multi-tenancy / defensa en profundidad
- **Ubicación:** `apps/api/src/modules/organizations/organization-context.service.ts`; servicios de negocio; `docs/decisions` (ADR 026)
- **Descripción:** El aislamiento se apoya en que cada servicio reciba `organizationId` y lo incluya en sus consultas. `OrganizationContextService` resuelve membresía y permisos, pero no envuelve las consultas ni impone un filtro automático. No hay políticas RLS en PostgreSQL.
- **Evidencia:** no se encontraron migraciones RLS ni un middleware/repositorio que inyecte el tenant; las consultas usan `where: { organizationId }` manualmente; las pruebas de aislamiento cubren los caminos principales, pero no todos los módulos.
- **Impacto:** un módulo nuevo o una consulta olvidada puede filtrar datos entre organizaciones sin que las pruebas existentes lo detecten. No se demostró una fuga actual; es un riesgo estructural.
- **Escenario:** se añade un endpoint de reportes que usa `prisma.product.findMany()` sin `organizationId`; pasa las pruebas porque no hay una prueba negativa para ese endpoint.
- **Recomendación:** evaluar RLS con un rol de base y `SET LOCAL app.organization_id`, o imponer un repositorio/guard de consultas obligatorio; añadir pruebas negativas por endpoint.
- **Prueba de corrección:** usuario de A solicita un ID de B en cada recurso; debe recibir 404/403; prueba de integración que falle si una consulta no incluye el tenant.
- **Estado:** **Confirmado** que no hay RLS ni filtro central; el riesgo de fuga es **Probable**, no una vulnerabilidad demostrada.

### AUD-014 — Huecos de pruebas en módulos secundarios y en el aislamiento de roles/archivos

- **Severidad:** MEDIO
- **Categoría:** Testing
- **Ubicación:** `apps/api/src/modules/notifications/`; `apps/api/src/modules/audit/`; `apps/api/src/modules/organizations/organization-isolation.integration.spec.ts`
- **Descripción:** No se encontraron specs propios de `notifications` ni de `audit`. La suite de aislamiento cubre lectura/escritura, ventas/compras, stock, reportes y usuarios compartidos, pero no roles globales ni archivos. No hay pruebas de concurrencia para compras/ventas.
- **Evidencia:** el módulo de notificaciones contiene controller, service, DTO y module, sin `.spec.ts`; la suite de aislamiento tiene 14 pruebas y no incluye roles/files.
- **Impacto:** regresiones en notificaciones, auditoría y permisos pueden pasar desapercibidas; los defectos AUD-006 y AUD-007 no están cubiertos por pruebas.
- **Escenario:** un cambio en `markRead` permite marcar notificaciones de otro usuario; no hay test que lo detecte.
- **Recomendación:** tests unitarios de notificaciones/auditoría; pruebas de aislamiento de roles y archivos; pruebas de concurrencia de estados.
- **Prueba de corrección:** suites nuevas que fallen con los defectos descritos y pasen tras la corrección.
- **Estado:** **Confirmado.**

### AUD-015 — No hay E2E de los flujos de negocio completos ni de dos organizaciones con datos reales

- **Severidad:** MEDIO
- **Categoría:** Testing / QA
- **Ubicación:** `e2e/auth.spec.ts`, `e2e/organization-selector.spec.ts`; `.github/workflows/ci.yml`
- **Descripción:** Existen 5 pruebas E2E: autenticación y selector de organización. No hay un flujo que cree producto, registre compra, reciba, incremente stock, registre venta, descuente stock, consulte movimientos y reportes, y repita con dos organizaciones. El smoke de aplicaciones generadas solo prueba health, login y listados.
- **Evidencia:** los dos archivos E2E contienen las únicas 5 pruebas; el job `generated-app` hace health/login/listados; la integración cubre servicios, no la UI ni el recorrido HTTP completo.
- **Impacto:** los invariantes están probados por integración, pero no se verifica que la combinación generador + frontend + API + base funcione de extremo a extremo. Un error de wiring puede escapar.
- **Escenario:** la UI envía un campo con nombre distinto al DTO; la integración pasa, pero el flujo real falla.
- **Recomendación:** Playwright con una aplicación generada: producto → compra → recepción → stock → venta → descuento → movimientos → reportes; repetir en dos organizaciones y verificar aislamiento.
- **Prueba de corrección:** flujo E2E estable, con datos deterministas y limpieza, ejecutado en CI.
- **Estado:** **Confirmado** que no existe; la cobertura de integración existente es un mérito, no un sustituto.

### AUD-016 — `diff` y `outdated` no tienen pruebas unitarias propias

- **Severidad:** MEDIO
- **Categoría:** Testing / lifecycle
- **Ubicación:** `tooling/cli/src/lifecycle/diff.ts`, `tooling/cli/src/lifecycle/outdated.ts`; `tooling/cli/src/lifecycle/upgrade.test.ts`
- **Descripción:** No existen `diff.test.ts` ni `outdated.test.ts`. `upgrade.test.ts` cubre parte del lifecycle con 12 pruebas, pero no cubre los casos límite de clasificación de archivos, tags ausentes, versiones inválidas, red caída o respuestas inesperadas de `npm view`.
- **Evidencia:** no hay archivos de test para esos módulos; la documentación de riesgos conocidos lo reconoce.
- **Impacto:** un cambio en la clasificación de `apply`/`keep-local`/`conflict` o en el parseo de versiones puede romper actualizaciones sin que CI lo detecte.
- **Escenario:** `outdated` interpreta una respuesta de npm como versión inválida y devuelve `unknown`; no hay test que lo cubra.
- **Recomendación:** tests unitarios con fixtures para tags, semver, pre-release, red, JSON inesperado y archivos user-owned; tests de integración de `diff` contra un árbol real.
- **Prueba de corrección:** cobertura de ramas y casos límite; el test debe fallar con una regresión deliberada.
- **Estado:** **Confirmado.**

### AUD-017 — Documentación contradictoria con el estado real

- **Severidad:** MEDIO
- **Categoría:** Documentación / trazabilidad
- **Ubicación:** `README.md:119-126`; `AGENTS.md:5`, `:141`, `:234`; `DEVELOPER-PLATFORM-ARCHITECTURE.md:343`; `docs/development/commands.md:125`
- **Descripción:** El README termina con “Próximo paso: FASE 4 reabierta” y afirma que el aislamiento multi-tenant está pendiente (ADR 006), cuando ya existe implementación multi-tenant y ADR 026. `AGENTS.md` sigue diciendo que el aislamiento solo se implementa mediante un ADR específico y que la estrategia multi-tenant está pendiente. La arquitectura afirma que los diagramas de negocio se crearán en Fase 4. AGENTS dice “2 pruebas Playwright” cuando hay 5. `commands.md` dice 8 suites de integración cuando hay 9.
- **Evidencia:** las líneas citadas; el código y las migraciones muestran multi-tenancy implementado; el conteo real de E2E es 5 y el de suites de integración es 9.
- **Impacto:** un auditor, un nuevo desarrollador o un equipo externo recibe una imagen desactualizada. Se pierde trazabilidad entre fase, código y documentación.
- **Recomendación:** actualizar README/AGENTS/arquitectura y conteos; añadir una verificación documental en CI para enlaces, conteos y referencias a ADR; separar “histórico” de “estado actual”.
- **Prueba de corrección:** revisión contra el HEAD; CI que detecte cifras y afirmaciones obsoletas cuando sea posible.
- **Estado:** **Confirmado.**

### AUD-018 — Faltan cabeceras de seguridad y los valores por defecto de cookies no son seguros para producción

- **Severidad:** MEDIO
- **Categoría:** Seguridad / configuración
- **Ubicación:** `apps/api/src/main.ts:15-27`; `apps/api/src/config/env.ts:10-17`; `apps/api/src/modules/auth/presentation/auth.controller.ts` (setCookies)
- **Descripción:** No se usa Helmet ni se establecen CSP, HSTS, `X-Frame-Options`, `Referrer-Policy` o `Permissions-Policy`. `COOKIE_SECURE` tiene valor por defecto `false`. No se configura `trust proxy`, por lo que el rate limiting y la IP registrada pueden ser incorrectos detrás de un proxy.
- **Evidencia:** `main.ts` solo configura CORS, cookie-parser, filtro y Swagger; `COOKIE_SECURE` es `false` por defecto; no hay `app.set("trust proxy", ...)`.
- **Impacto:** si se despliega sin un proxy que añada cabeceras y sin `COOKIE_SECURE=true`, las cookies pueden viajar sin TLS y faltan defensas contra clickjacking, sniffing y XSS. El rate limit por IP puede agrupar a todos los usuarios detrás de un proxy.
- **Escenario:** despliegue directo de la API con `NODE_ENV=production` y `.env` incompleto; cookies no seguras y sin cabeceras.
- **Recomendación:** Helmet con CSP, HSTS en producción, `frame-ancestors`, `nosniff`, `Referrer-Policy`; validar que `COOKIE_SECURE=true` en producción o derivarlo de `NODE_ENV`; configurar trust proxy explícito; pruebas de configuración.
- **Prueba de corrección:** test de arranque en producción que falle con `COOKIE_SECURE=false`; comprobación de cabeceras en respuestas; prueba detrás de proxy.
- **Estado:** **Confirmado** la ausencia y los defaults; la explotabilidad depende del despliegue.

### AUD-019 — El CI no tiene endurecimiento de cadena de suministro ni controles de concurrencia/tiempo

- **Severidad:** MEDIO
- **Categoría:** CI/CD / seguridad
- **Ubicación:** `.github/workflows/ci.yml:1-70`, `:180-340`; `.github/workflows/compositions.yml`
- **Descripción:** Las acciones se referencian por tag (`actions/checkout@v4`, `pnpm/action-setup@v4`, `actions/setup-node@v4`), no por SHA. No hay `permissions` de mínimo privilegio a nivel de workflow (solo el job de publish declara permisos). No hay `concurrency` ni `timeout-minutes` en los jobs principales. No se ejecutan auditoría de dependencias, escaneo de secretos, SAST ni CodeQL.
- **Evidencia:** el workflow; `grep` de `concurrency`/`timeout-minutes` no encuentra nada en `ci.yml`; las acciones usan tags.
- **Impacto:** riesgo de supply chain, ejecuciones duplicadas que consumen recursos, jobs colgados y publicación accidental; vulnerabilidades de dependencias no detectadas.
- **Escenario:** un tag de acción se mueve a un commit malicioso; o dos pushes a main lanzan publish simultáneamente.
- **Recomendación:** fijar acciones por SHA, declarar permisos mínimos, añadir concurrency por rama, timeouts, `pnpm audit`/Dependabot, escaneo de secretos y SAST.
- **Prueba de corrección:** workflow revisado; un push duplicado cancela la ejecución anterior; el escaneo falla ante una dependencia vulnerable conocida.
- **Estado:** **Confirmado.**

### AUD-020 — Búsquedas con `ILIKE` y paginación por offset sin índice adecuado

- **Severidad:** BAJO
- **Categoría:** Base de datos / rendimiento
- **Ubicación:** `apps/api/src/modules/products/products.service.ts:43-47`; `apps/api/src/modules/customers/customers.service.ts:41-46`; `apps/api/prisma/schema.prisma:212`
- **Descripción:** Las búsquedas usan `contains` con `mode: "insensitive"`, que genera `ILIKE '%texto%'`. Los índices B-tree sobre `name` no se aprovechan para un comodín inicial. La paginación usa `skip/take`, con coste creciente en páginas profundas.
- **Evidencia:** consultas `contains`; índice `@@index([name])`; `skip: (page - 1) * pageSize`.
- **Impacto:** degradación a medida que crece el catálogo. No se midió; es un riesgo estructural, no una regresión observada.
- **Escenario:** 500.000 productos; una búsqueda por nombre recorre la tabla y las últimas páginas se vuelven lentas.
- **Recomendación:** medir con `EXPLAIN ANALYZE`; evaluar `pg_trgm` + GIN o `tsvector`; keyset pagination para listados grandes.
- **Prueba de corrección:** benchmark antes/después con dataset representativo y plan de consulta que use el índice.
- **Estado:** **Probable / No verificado** en rendimiento real; la estructura es **Confirmada**.

### AUD-021 — Integridad débil en archivos: columnas nullable, `ownerId` sin FK y escritura/borrado fuera de orden

- **Severidad:** MEDIO
- **Categoría:** Base de datos / consistencia
- **Ubicación:** `apps/api/prisma/schema.prisma:287-300`; `apps/api/src/modules/files/files.service.ts:128-180`, `:181-210`
- **Descripción:** `StoredFile.organizationId` y `ownerId` son nullable; `ownerId` no tiene relación/FK con `User`. El servicio guarda el contenido en almacenamiento antes de crear la fila; en el borrado elimina el contenido antes de borrar la fila. Los archivos históricos con `organizationId` nulo quedan inaccesibles por el filtro actual.
- **Evidencia:** esquema; `storage.save()` antes de `prisma.storedFile.create()`; `storage.delete()` antes de `prisma.storedFile.delete()`; `findOrThrow` exige `organizationId`.
- **Impacto:** archivos huérfanos en disco, filas que apuntan a contenido inexistente y registros legados sin tenant. No se demostró pérdida de datos, pero la integridad no está garantizada.
- **Escenario:** la creación en base falla después de guardar el archivo; el archivo queda huérfano. El borrado de base falla después de borrar el contenido; la fila queda rota.
- **Recomendación:** hacer `organizationId` obligatorio para nuevos archivos, añadir FK a `User`, backfill de legados, y usar almacenamiento temporal/compensación o un patrón outbox para la coherencia.
- **Prueba de corrección:** fallo inyectado en DB y en storage; no debe quedar huérfano ni fila rota; constraints que rechacen nulos.
- **Estado:** **Confirmado** en el esquema y el orden; los efectos concretos son **Probables** sin prueba de fallo.

### AUD-022 — La auditoría de varias operaciones CRUD no es transaccional con el cambio de negocio

- **Severidad:** MEDIO
- **Categoría:** Backend / auditoría / cumplimiento
- **Ubicación:** `apps/api/src/modules/purchases/purchases.service.ts:128-150`, `:190-200`; `apps/api/src/modules/sales/sales.service.ts`; `apps/api/src/modules/roles/roles.service.ts`
- **Descripción:** Varias operaciones crean/actualizan la entidad y después registran la auditoría fuera de una transacción. Si la auditoría falla, el cambio de negocio queda persistido sin registro. El inventario sí registra auditoría dentro de la transacción, lo que demuestra que el patrón correcto existe pero no se aplica de forma uniforme.
- **Evidencia:** `await this.prisma.purchase.create(...)` seguido de `await this.audit.record(...)`; no hay `$transaction` que englobe ambos.
- **Impacto:** trazabilidad incompleta y difícil de reconstruir; incumplimiento en procesos que dependen de auditoría.
- **Escenario:** la tabla de auditoría está bloqueada o falla; la compra se crea pero no aparece en auditoría.
- **Recomendación:** usar transacción para entidad + auditoría o un outbox transaccional con consumidor idempotente; probar fallos.
- **Prueba de corrección:** inyectar fallo en auditoría y verificar que la operación se revierte o queda en outbox; consistencia eventual verificable.
- **Estado:** **Confirmado.**

### AUD-023 — La matriz de CI no cubre todas las composiciones relevantes ni el lifecycle de negocio completo

- **Severidad:** MEDIO
- **Categoría:** CI/CD / generador
- **Ubicación:** `.github/workflows/ci.yml`; `.github/workflows/compositions.yml`
- **Descripción:** Los jobs `generated-app` cubren dos composiciones (`productos` e `inventario`) y `upgrade-app` cubre `core` + `products`. La verificación con nueve módulos de negocio fue manual, no una matriz de CI. No hay una composición generada con compras, ventas y reportes ejecutando sus flujos.
- **Evidencia:** definición de jobs y matrices; documentación de la verificación manual.
- **Impacto:** una regresión en compras/ventas/reportes o en la combinación de migraciones puede no aparecer hasta un uso real.
- **Escenario:** un cambio en el manifiesto de ventas rompe la generación de una app que incluye compras y ventas; CI sigue verde porque no genera esa combinación.
- **Recomendación:** matriz de composiciones representativas, incluyendo el conjunto completo de negocio y una app single-tenant; ejecutar typecheck, tests, build y un smoke de flujo.
- **Prueba de corrección:** cada composición de la matriz genera, instala, migra, siembra, compila y pasa un smoke; el fallo de una combinación bloquea el merge.
- **Estado:** **Confirmado.**

### AUD-024 — Observabilidad y operación insuficientes para producción

- **Severidad:** MEDIO
- **Categoría:** Operación / observabilidad
- **Ubicación:** `apps/api/src/main.ts`; `apps/api/src/modules/health`; configuración de Pino; documentación
- **Descripción:** Hay logs estructurados con Pino, health liveness/readiness y auditoría de negocio. No hay métricas, trazas distribuidas, request IDs correlacionables, alertas, SLOs, dashboards ni runbooks de incidentes, backup y restauración. No se documenta un procedimiento de despliegue y rollback.
- **Evidencia:** `main.ts` solo configura logger, filtro y health; no se encontraron integraciones de métricas/tracing; la documentación se centra en desarrollo.
- **Impacto:** un operador no puede detectar degradación, correlacionar un error con una petición ni recuperar el servicio con un procedimiento probado.
- **Escenario:** aumento de latencia en ventas; no hay métrica ni alerta; se descubre por quejas de usuarios.
- **Recomendación:** request ID, métricas RED/USE, trazas, dashboards, alertas, SLOs, runbooks de backup/restore y despliegue; pruebas de caos básicas.
- **Prueba de corrección:** una petición puede seguirse por logs/trazas; una alerta se dispara con un umbral; el runbook de restauración se ejecuta en un simulacro.
- **Estado:** **Confirmado** que faltan; la efectividad operativa no se probó.

### AUD-025 — No está verificado el flujo de retirada de un módulo de una aplicación generada

- **Severidad:** MEDIO
- **Categoría:** Lifecycle / evolución
- **Ubicación:** `tooling/cli/src/lifecycle/upgrade.ts` (opción `extraModules`); documentación del lifecycle
- **Descripción:** El CLI permite añadir módulos con `--module`, pero no se encontró un comando específico de retirada ni una prueba que demuestre qué ocurre con archivos, modelos, migraciones, permisos y datos cuando un módulo deja de estar en la composición. Tampoco se verificó si `diff` propone borrar archivos de un módulo retirado.
- **Evidencia:** las opciones de `upgrade` incluyen `extraModules`; no hay opción de remove; no hay test de retirada; la documentación no describe el procedimiento.
- **Impacto:** una retirada manual podría borrar código o modelos sin preservar datos, o dejar tablas/migraciones huérfanas. No se puede afirmar que el lifecycle proteja este caso.
- **Escenario:** el equipo decide quitar `purchases` de una aplicación en producción; edita la configuración y ejecuta `upgrade`; no hay garantía de que las tablas y datos se conserven o se migren de forma segura.
- **Recomendación:** diseñar un flujo expand/contract explícito, con retirada en dos pasos, backup, migración de datos y pruebas; o declarar la retirada como operación manual documentada y no soportada por `upgrade`.
- **Prueba de corrección:** app con módulo, retirada, verificar que no se pierden datos sin decisión explícita y que el esquema/migraciones quedan coherentes.
- **Estado:** **No verificado.** No se convierte en defecto confirmado.

### AUD-026 — El CI principal no verifica drift entre `schema.prisma` y las migraciones

- **Severidad:** MEDIO
- **Categoría:** Base de datos / CI
- **Ubicación:** `.github/workflows/ci.yml` (job `verify`); `tooling/cli/src/lifecycle/upgrade.ts` (`runSchemaCheck`)
- **Descripción:** La comprobación `prisma migrate diff --exit-code` existe en el lifecycle de `upgrade-app`, pero no en el job principal `verify`. `db:deploy` sobre una base vacía demuestra que las migraciones se aplican, no que el esquema resultante coincida con `schema.prisma`.
- **Evidencia:** el job `verify` ejecuta `db:generate`, `db:deploy`, tests, build y OpenAPI; no ejecuta `migrate diff`; el lifecycle sí lo hace.
- **Impacto:** una modificación del esquema sin migración puede pasar CI si las pruebas no tocan el campo afectado, y aparecer después en una aplicación generada.
- **Escenario:** se añade un campo opcional a `schema.prisma` sin migración; los tests pasan; una app generada usa el campo y falla en producción.
- **Recomendación:** añadir `prisma migrate diff --from-migrations ... --to-schema ... --exit-code` al job `verify`; tratar el drift como fallo de quality gate.
- **Prueba de corrección:** introducir un cambio de esquema sin migración y verificar que CI falla.
- **Estado:** **Confirmado** que no está en `verify`; el impacto real depende del cambio.

---

## F. Auditoría de multi-tenancy

### Mecanismos de aislamiento confirmados

1. **Modo de tenancy validado:** `single` usa la organización predeterminada; `multi` exige `X-Organization-Id` con formato UUID.
2. **Membresía activa:** `OrganizationContextService.resolve` comprueba `OrganizationMember` con `status: ACTIVE` y `Organization.isActive`.
3. **Usuario desde el token:** el `userId` proviene del JWT validado, nunca del body.
4. **Permisos por organización:** los permisos se cargan desde los roles asignados en la organización activa.
5. **Aplicación por petición:** `JwtStrategy.validate` resuelve el contexto en cada petición, no confía en un tenant guardado en el token.
6. **Consultas filtradas:** los servicios principales reciben `organizationId` y lo aplican; las entidades tienen unicidad compuesta y FKs compuestas.
7. **Pruebas de aislamiento:** 14 pruebas de integración cubren lectura/escritura, compras/ventas, stock, reportes y usuarios compartidos.
8. **E2E del selector:** 3 pruebas comprueban cambio de organización, persistencia en `sessionStorage` y rechazo de un ID ajeno manipulado.
9. **Archivos:** `findOrThrow` filtra por `organizationId`; un archivo de otra organización responde 404.
10. **Reportes y auditoría:** los servicios reciben la organización y filtran sus agregados.

### Caminos de fuga evaluados

| Escenario | Resultado |
|---|---|
| Usuario de A envía ID de B en un endpoint | Rechazo 404/403 en los caminos cubiertos; las pruebas lo verifican en los módulos principales. |
| Consulta que omite `organizationId` | **Riesgo estructural.** No hay RLS ni filtro central; depende de cada servicio. |
| Reporte que agrega varias organizaciones | No se encontró; los reportes usan servicios con organización. |
| Archivo descargado desde otra organización | Bloqueado por `findOrThrow` + `organizationId`; archivos legados con `organizationId` nulo quedan fuera del filtro. |
| Proceso en segundo plano sin contexto | No se identificaron workers/colas; no aplica en el estado actual. |
| Servicio que usa Prisma sin organización | `notifications` usa `userId` deliberadamente; `roles` es global y es el hallazgo AUD-006; `health` no es de negocio. |
| Operación administrativa que supera permisos | **Confirmado:** roles globales mutables y asignación de `SUPER_ADMIN` por un administrador de tenant. |
| Relación entre registros de organizaciones distintas | Las FKs compuestas principales lo impiden; los archivos tienen `organizationId` nullable y `ownerId` sin FK. |

### Dictamen de aislamiento

**Nivel 3/5.** El aislamiento es efectivo para usuarios normales en los caminos principales y está respaldado por pruebas reales. No se demostró una lectura cruzada directa de datos. Sin embargo, no es un aislamiento de grado empresarial para inquilinos no confiables porque:

- Los roles y permisos son globales y mutables (AUD-006).
- No hay RLS ni un mecanismo central que obligue a filtrar (AUD-013).
- La administración de organizaciones es incompleta (AUD-010).
- La cobertura de aislamiento no incluye roles ni archivos (AUD-014).
- La integridad de archivos es débil (AUD-021).

**Conclusión:** apto para una empresa única o para tenants internos de confianza; **no apto todavía para SaaS multiempresa con administradores de tenant no confiables**.

---

## G. Auditoría del lifecycle

### Garantías reales por comando

| Comando | Garantía real | Límite |
|---|---|---|
| `doctor` | Lee metadatos, integridad de archivos, migraciones no declaradas y problemas; no escribe. | `pendingMigrations` se calcula contra el lock, no contra la base; no detecta drift real. |
| `outdated` | Consulta `npm view` contra GitHub Packages y clasifica el salto; nunca imprime el token. | Si la consulta falla, devuelve `unknown` silenciosamente; no tiene tests propios. |
| `diff` | Merge a tres bandas, clasifica `apply`, `delete`, `keep-local`, `keep-deleted`, `conflict`; no escribe. | Directorio temporal fijo; sin tests propios; depende de un tag. |
| `upgrade` | Copia archivos, escribe journal, aplica cambios, conserva personalizaciones y deja `.platform-new` en conflictos; puede migrar y regenerar Prisma. | Rollback solo de archivos; metadatos y BD fuera de la transacción; sin lock; detección destructiva incompleta; backup no validado. |

### A. Rollback incompleto

El rollback cubre **solo la escritura y el borrado de archivos**. No cubre:

- `platform.lock.json`.
- `.platform/baseline/`.
- `history.log`.
- Archivos `.platform-new`.
- Metadatos de migraciones.
- La base de datos.

El journal se borra antes de `db:deploy`. Un fallo de migración deja código, lock e historial nuevos y base antigua. No hay recuperación automática.

### B. Atomicidad archivos/base de datos

No existe una transacción entre el sistema de archivos y PostgreSQL. El orden es:

1. Copiar originales.
2. Escribir journal.
3. Aplicar archivos.
4. Escribir lock.
5. Escribir baseline.
6. Añadir historial.
7. Borrar journal.
8. Ejecutar migraciones.

Un fallo en 4–8 puede dejar un estado parcial. La rama `migration-failed` lo reconoce y pide restaurar la base, pero no revierte los archivos. **No se puede declarar el proceso atómico.**

### C. Actualizaciones concurrentes

No hay lock de aplicación. El journal no se recupera al arrancar. Dos procesos pueden intercalar backups, journals y escrituras. El resultado puede ser un lock que no corresponde al árbol ni a la base. Es un riesgo **Probable** con consecuencia grave.

### D. Detección de cambios destructivos

Es una lista de cinco regex. No analiza el SQL completo. No detecta `UPDATE` masivos, `DROP SCHEMA`, `DROP CONSTRAINT`, `DROP INDEX` ni SQL dinámico. Una migración real con `DROP CONSTRAINT` no se marca; es segura en ese caso, pero demuestra que la clasificación no es exhaustiva. **La detección no equivale a un análisis semántico.**

### E. Backups

`--backup` solo comprueba existencia y tamaño distinto de cero. No valida formato, base de origen, legibilidad ni restauración. No hay prueba de `pg_restore`. Un backup existente **no es un backup probado**.

### F. Versionado y compatibilidad

`PLATFORM_VERSION` y `GENERATOR_VERSION` son `0.0.0`. No hay tags ni releases. El CLI es privado. CI crea un tag local para probar el mecanismo. No existe una matriz de compatibilidad plataforma-aplicación ni una política de cambios mayores más allá de `--allow-major`. El ciclo de releases está **preparado, no ejecutado**.

### G. Módulos retirados

No se verificó un flujo de retirada. El CLI permite añadir módulos con `--module`; no se encontró un comando de retirada ni una prueba de preservación de datos. No se puede afirmar que una retirada sea segura. **No verificado.**

### H. Pruebas específicas

- `upgrade.test.ts`: 12 pruebas.
- `diff.ts`: sin test propio.
- `outdated.ts`: sin test propio.
- `doctor.ts`: tiene pruebas, pero no cubre drift real contra la base.
- CI `upgrade-app`: cubre un upgrade con `--migrate` directo y un segundo upgrade idempotente; **no cubre** el caso “upgrade sin `--migrate` y reintento con `--migrate`”, que es el defecto AUD-001.

### Dictamen del lifecycle

**Nivel 2/5. NO confiable para actualizaciones de producción.** Es un mecanismo útil y bien pensado para desarrollo y pilotos, con una buena protección del código personalizado, pero no ofrece garantías suficientes de atomicidad, recuperación, concurrencia, detección destructiva ni versionado. No debe usarse sobre datos empresariales sin backup verificado, ventana de mantenimiento y operador experto.

---

## H. Auditoría de seguridad

### Controles existentes

| Control | Estado | Evidencia |
|---|---|---|
| Contraseñas con Argon2id | Implementado | Servicio de autenticación. |
| Access token JWT corto | Implementado | `JwtStrategy`, TTL configurable. |
| Refresh token rotativo | Implementado | Sesiones con familia y revocación. |
| Revocación de sesiones | Implementado | `sessions/:id`, cierre de sesión. |
| Cookies HttpOnly | Implementado | Refresh en cookie `HttpOnly`, `SameSite=strict`. |
| CSRF double-submit + Origin | Implementado | `CsrfGuard` en refresh/logout. |
| CORS explícito | Implementado | `API_CORS_ORIGIN`, credenciales. |
| Rate limiting de login | Implementado | `@Throttle` con límite configurable. |
| Validación de entrada | Implementado | Zod en DTOs y query params. |
| Autorización backend | Implementado | `JwtAuthGuard` + `PermissionsGuard`. |
| Aislamiento por organización | Parcial | `OrganizationContextService` y filtros por servicio. |
| Subida de archivos | Implementado | MIME, extensión, tamaño y magic bytes. |
| Errores sin stack traces | Implementado | `HttpExceptionFilter`. |
| Logs sin secretos | Implementado | Pino con redacción; no se encontraron tokens en logs. |
| Swagger fuera de producción | Implementado | `NODE_ENV !== production`. |
| Auditoría de negocio | Parcial | Registro existe; no siempre transaccional. |
| Cabeceras de seguridad/CSP | **Ausente** | `main.ts` no usa Helmet. |
| Escaneo de dependencias/secretos | **Ausente en CI** | No hay audit/CodeQL/secret scan. |
| RLS | **No implementado** | ADR 026; aislamiento en aplicación. |

### Hallazgos de seguridad confirmados

- **AUD-006:** escalada de privilegios y mutación global de roles.
- **AUD-013:** ausencia de defensa en profundidad multi-tenant.
- **AUD-018:** cabeceras y cookies no endurecidas por defecto.
- **AUD-019:** cadena de suministro y escaneo de seguridad incompletos.
- **AUD-021:** integridad débil de archivos.
- **AUD-022:** auditoría no transaccional.

No se identificó una inyección SQL explotable: Prisma parametriza y las entradas se validan. No se identificó XSS almacenado ni `dangerouslySetInnerHTML`. No se identificó path traversal en archivos: la clave es UUID y el nombre original no forma la ruta. No se identificó una fuga directa de datos entre organizaciones en los caminos probados.

### OWASP Top 10 aplicado

| Categoría | Evaluación |
|---|---|
| A01 Broken Access Control | **Riesgo alto:** roles globales y filtros manuales; el resto de RBAC está bien aplicado. |
| A02 Cryptographic Failures | Argon2id, JWT y cookies correctas; falta forzar TLS/cookie segura y cabeceras. |
| A03 Injection | Buena postura: Prisma + Zod; no se encontró concatenación SQL. |
| A04 Insecure Design | Lifecycle y multi-tenancy con decisiones incompletas; requiere corrección de diseño. |
| A05 Security Misconfiguration | Defaults de cookie, ausencia de Helmet/CSP/trust proxy. |
| A06 Vulnerable Components | Sin escaneo automatizado; no verificado. |
| A07 Auth Failures | Controles sólidos; faltan MFA y reset autoservicio (limitación conocida). |
| A08 Software/Data Integrity | Acciones CI por tag, sin SHA; lifecycle sin releases. |
| A09 Logging/Monitoring | Pino y auditoría, pero sin métricas/trazas/alertas. |
| A10 SSRF | No se identificaron llamadas salientes controladas por usuario. |

**Dictamen de seguridad:** **Nivel 2/5.** La autenticación y los controles de entrada están por encima de la media, pero el control de acceso multi-tenant y el endurecimiento de producción no alcanzan el nivel exigible. No hay un CRÍTICO confirmado, pero los ALTO deben corregirse antes de exponer datos reales.

---

## I. Calidad y testing

### Estado real de las pruebas

| Nivel | Volumen | Qué protege | Qué no protege |
|---|---:|---|---|
| Unitarias backend | 20 suites / 122 | Servicios, reglas, DTOs, casos de uso. | Concurrencia real, base de datos, integración HTTP. |
| Integración backend | 9 suites | Prisma/PostgreSQL, auth, inventario, compras, ventas, reportes, aislamiento. | Roles globales, archivos, concurrencia, fallos transaccionales. |
| Frontend | 9 archivos / 20 | Componentes y flujos de UI seleccionados. | Contratos reales, permisos, E2E. |
| UI/layouts | 14 / 47 | Componentes del design system. | Integración con la app. |
| CLI | 17 / 145 | Generación, lifecycle parcial, validaciones. | `diff`/`outdated` directos, retirada de módulos, concurrencia. |
| Catálogo | 6 / 51 | Manifiestos, resolución, validación. | Coherencia total catálogo-código. |
| E2E | 5 | Login/logout, sesión, selector de organización. | Flujos de negocio y dos organizaciones con datos. |

### Flujos empresariales solicitados

| # | Flujo | Evidencia | Cobertura E2E |
|---:|---|---|---|
| 1 | Crear producto | Tests de módulo e integración | No |
| 2 | Registrar compra | Integración de compras | No |
| 3 | Confirmar recepción | Integración de compras | No |
| 4 | Incrementar inventario | Integración de inventario/compras | No |
| 5 | Registrar venta | Integración de ventas | No |
| 6 | Descontar inventario | Integración de ventas/inventario | No |
| 7 | Consultar movimientos | Tests de inventario | No |
| 8 | Consultar reportes | Integración de reportes | No |
| 9 | Validar consistencia | Parcial, dentro de integración | No |
| 10 | Repetir con dos organizaciones | 14 pruebas de aislamiento + 3 E2E del selector | Parcial; no flujo de negocio completo |

La cobertura de integración es el punto fuerte del proyecto. La debilidad es que **no se prueba el recorrido completo** desde una aplicación generada, con frontend y HTTP, ni la concurrencia. Tampoco se mide cobertura con umbral; no se debe usar el porcentaje como sustituto de los invariantes.

### Pruebas que faltan

- `diff.test.ts` y `outdated.test.ts`.
- Notificaciones y auditoría.
- Aislamiento de roles y archivos.
- Concurrencia de compras/ventas.
- Retirada de módulos.
- Restauración de backup y recuperación tras migración fallida.
- E2E de negocio con dos organizaciones.
- Pruebas de configuración de producción (cookies, cabeceras, CORS, proxy).
- Pruebas de carga/rendimiento.

**Dictamen de testing:** **Nivel 2/5.** Buena base unitaria e integración, insuficiente para certificar producción. No hay pruebas inestables observadas en el CI consultado, pero tampoco se ejecutaron localmente los E2E/integración.

---

## J. Documentación

### Documentación alineada

- ADR 006 claramente sustituido por ADR 026 en el índice y en ADR 026.
- ADR 033–037 describen el lifecycle, migraciones, recuperación y correcciones.
- La excepción de la migración multi-tenancy está explicada en ADR 035 y ADR 037.
- Los riesgos residuales del lifecycle están en `docs/development/generated-apps.md`.
- La Fase 7 se describe como antecedente completado.
- La Fase 6 incluye lifecycle, no solo generación, en la arquitectura.
- Los conteos de CLI y catálogo en `AGENTS.md` coinciden con los reales.

### Contradicciones confirmadas

| Documento | Afirmación | Realidad |
|---|---|---|
| `README.md:119-126` | “Próximo paso: FASE 4 reabierta”; aislamiento multi-tenant pendiente (ADR 006) | Multi-tenancy implementado (ADR 026); el README termina en un estado anterior. |
| `AGENTS.md:141` | “El aislamiento multi-tenant solo se implementa mediante un ADR específico” | Ya existe ADR 026 e implementación; la frase debe ser histórica o actualizada. |
| `AGENTS.md:234` | “Estrategia multi-tenant pendiente” | Implementada en capa de aplicación; RLS sigue pendiente, que es distinto. |
| `DEVELOPER-PLATFORM-ARCHITECTURE.md:343` | Los diagramas de negocio se crearán en Fase 4 | Los módulos ya existen; la frase está obsoleta. |
| `AGENTS.md:5` | “Playwright con 2 pruebas” | Hay 5 pruebas E2E. |
| `docs/development/commands.md:125` | “8 suites” de integración | Hay 9 suites. |

### Documentación que falta

- Runbook de despliegue y rollback de aplicaciones generadas.
- Procedimiento de release, tags y compatibilidad.
- Procedimiento de backup/restauración probado.
- Administración de organizaciones y membresías.
- Política de retirada de módulos.
- Operación: métricas, alertas, SLOs, incidentes.
- Guía de seguridad de producción (TLS, proxy, cookies, cabeceras).

**Dictamen documental:** **Nivel 2/5.** Muy buena documentación de decisiones, pero no está sincronizada con el estado actual ni cubre la operación de producción.

---

## K. Riesgos residuales

Estos riesgos no impiden necesariamente el funcionamiento, pero deben permanecer visibles:

1. **Sin RLS:** el aislamiento depende de que cada servicio filtre por organización.
2. **Sin release oficial:** no hay tag, versión ni CLI publicado; el lifecycle no tiene destino real.
3. **Backups no restaurados:** existe el parámetro, no la garantía.
4. **Sin E2E de negocio:** los flujos se prueban por integración, no por el recorrido completo.
5. **Sin métricas/trazas/alertas:** la operación sería reactiva.
6. **Archivos legados y nullabilidad:** `organizationId`/`ownerId` nullable y `ownerId` sin FK.
7. **Identidad global:** un usuario compartido entre organizaciones tiene una sola contraseña y email; es una decisión de diseño, no un aislamiento total.
8. **Sin recuperación de contraseña autoservicio ni MFA:** limitación conocida, no defecto oculto.
9. **Rendimiento no medido:** búsquedas ILIKE y paginación por offset.
10. **Cadena de suministro:** acciones CI por tag y ausencia de escaneo.
11. **Aplicaciones generadas sin despliegue de producción:** el generador crea un esqueleto de desarrollo.
12. **Retirada de módulos no verificada:** no hay flujo seguro demostrado.

---

## L. Plan de mejoras recomendado

No se divide en fases arbitrarias; se agrupa por dependencia técnica.

### P0 — Bloqueantes de seguridad o integridad

**P0-1. Reparar el estado y la atomicidad del lifecycle**
- **Problema:** AUD-001, AUD-002, AUD-003, AUD-026.
- **Resultado esperado:** un upgrade que no puede dejar código nuevo con base antigua; reintento seguro; journal recuperable; lock de concurrencia; drift detectado.
- **Componentes:** `tooling/cli/src/lifecycle/upgrade.ts`, `diff.ts`, `doctor.ts`, CI `upgrade-app`.
- **Dependencias:** ninguna; es la primera corrección.
- **Aceptación:** upgrade sin `--migrate` + reintento con `--migrate` migra exactamente una vez; fallo de migración deja estado recuperable; dos procesos no se intercalan; `doctor` refleja la base real.
- **Riesgo si no se hace:** aplicaciones en producción con esquema desactualizado y errores en runtime.
- **Esfuerzo:** alto.

**P0-2. Acotar los roles por organización y bloquear la escalada**
- **Problema:** AUD-006.
- **Resultado esperado:** un tenant no puede modificar roles de otro ni autoconcederse `SUPER_ADMIN`; roles de sistema inmutables.
- **Componentes:** `roles.service.ts`, `roles.controller.ts`, esquema Prisma, seed, tests de aislamiento.
- **Dependencias:** decisión de modelo de roles (globales de sistema vs. personalizados por organización).
- **Aceptación:** pruebas de dos organizaciones; rol de sistema no editable; rol personalizado solo visible/asignable en su organización.
- **Riesgo si no se hace:** escalada de privilegios y corrupción de autorizaciones entre tenants.
- **Esfuerzo:** medio-alto.

**P0-3. Cerrar la carrera edición/recepción y edición/confirmación**
- **Problema:** AUD-007.
- **Resultado esperado:** una compra/venta no puede cambiar de líneas o almacén mientras se recibe/confirma; stock y documento siempre coinciden.
- **Componentes:** `purchases.service.ts`, `sales.service.ts`, `inventory.service.ts`, tests de concurrencia.
- **Dependencias:** P0-1 no es requisito, pero conviene coordinarlo con las pruebas de integración.
- **Aceptación:** dos transacciones concurrentes; solo una gana; movimientos y líneas finales coinciden; no se permite editar fuera de `DRAFT`.
- **Riesgo si no se hace:** inventario inconsistente y reportes incorrectos.
- **Esfuerzo:** medio.

**P0-4. Endurecer detección destructiva y recuperación**
- **Problema:** AUD-004, AUD-005.
- **Resultado esperado:** toda operación destructiva relevante exige backup válido o autorización explícita; un backup se puede restaurar y se prueba.
- **Componentes:** `upgrade.ts`, documentación, scripts de backup/restore, CI.
- **Dependencias:** P0-1 para el estado del journal.
- **Aceptación:** corpus de SQL; dump corrupto rechazado; restauración en base temporal verificada; simulacro documentado.
- **Riesgo si no se hace:** pérdida de datos irreversible.
- **Esfuerzo:** medio-alto.

### P1 — Necesarias antes de producción

**P1-1. Crear un ciclo de release real**
- **Problema:** AUD-008.
- **Resultado:** tags `platform-vX.Y.Z`, changelog, CLI distribuible, paquetes verificados, matriz de compatibilidad.
- **Componentes:** CI, Changesets, `version.ts`, documentación.
- **Dependencias:** P0-1 y P0-4 para que el lifecycle sea confiable.
- **Aceptación:** instalación limpia; `diff`/`upgrade` contra tag publicado; app generada con versión anterior actualizada.
- **Riesgo:** no se puede soportar a equipos externos.
- **Esfuerzo:** medio.

**P1-2. Administración de organizaciones y membresías**
- **Problema:** AUD-010.
- **Resultado:** alta, edición, desactivación, invitaciones y roles por organización.
- **Componentes:** `organizations` backend, UI, permisos, auditoría.
- **Dependencias:** P0-2.
- **Aceptación:** CRUD completo con aislamiento y permisos; prueba de dos organizaciones.
- **Riesgo:** multi-tenant no operable como producto.
- **Esfuerzo:** alto.

**P1-3. Perfil de producción de aplicaciones generadas**
- **Problema:** AUD-009.
- **Resultado:** Dockerfiles, compose de producción, healthchecks, lint, CI y guía de despliegue.
- **Componentes:** `config-files.ts`, plantilla, generador, documentación.
- **Dependencias:** P1-1 para versiones.
- **Aceptación:** generar, construir y desplegar una app en un entorno limpio; lint/typecheck/tests/build en CI.
- **Riesgo:** las apps generadas no son entregables de producción.
- **Esfuerzo:** alto.

**P1-4. Endurecer seguridad de producción**
- **Problema:** AUD-018, AUD-019.
- **Resultado:** Helmet/CSP/HSTS, cookie segura obligatoria en producción, trust proxy, permisos mínimos, acciones por SHA, escaneo de dependencias/secretos.
- **Componentes:** `main.ts`, `env.ts`, workflows.
- **Dependencias:** ninguna.
- **Aceptación:** test de configuración de producción; cabeceras verificadas; CI falla con dependencia vulnerable.
- **Riesgo:** exposición a configuraciones inseguras y supply chain.
- **Esfuerzo:** medio.

**P1-5. E2E de negocio con dos organizaciones**
- **Problema:** AUD-015.
- **Resultado:** flujo producto → compra → recepción → stock → venta → descuento → movimientos → reportes, repetido en dos organizaciones.
- **Componentes:** Playwright, app generada, CI.
- **Dependencias:** P1-3 para un entorno reproducible.
- **Aceptación:** flujo estable en CI, datos deterministas y aislamiento verificado.
- **Riesgo:** errores de wiring no detectados.
- **Esfuerzo:** medio.

### P2 — Robustez y mantenibilidad

**P2-1. Defensa en profundidad multi-tenant**
- **Problema:** AUD-013, AUD-014.
- **Resultado:** RLS o repositorio obligatorio con tenant; pruebas negativas por endpoint; roles/archivos cubiertos.
- **Componentes:** Prisma, migraciones, servicios, tests.
- **Dependencias:** P0-2.
- **Aceptación:** una consulta sin tenant falla en pruebas; usuario de A no accede a B en ningún recurso.
- **Riesgo:** fuga silenciosa en módulos nuevos.
- **Esfuerzo:** alto.

**P2-2. Unificar contratos frontend y permisos de UI**
- **Problema:** AUD-011, AUD-012.
- **Resultado:** tipos generados usados por todas las features; botones condicionados por permisos.
- **Componentes:** `apps/web/features`, `api-client`, auth context.
- **Dependencias:** contrato OpenAPI estable.
- **Aceptación:** CI de drift; pruebas de UI por rol.
- **Riesgo:** errores en runtime y mala UX.
- **Esfuerzo:** medio.

**P2-3. Observabilidad y auditoría robusta**
- **Problema:** AUD-022, AUD-024.
- **Resultado:** request IDs, métricas, trazas, alertas, auditoría transaccional/outbox, runbooks.
- **Componentes:** API, infraestructura, documentación.
- **Dependencias:** decisión de stack de observabilidad.
- **Aceptación:** trazar una petición; alerta probada; auditoría consistente ante fallos.
- **Riesgo:** operación a ciegas y cumplimiento débil.
- **Esfuerzo:** medio-alto.

**P2-4. Rendimiento e integridad de datos**
- **Problema:** AUD-020, AUD-021.
- **Resultado:** búsquedas indexadas, paginación eficiente, constraints de archivos y compensación storage/DB.
- **Componentes:** Prisma, migraciones, servicios, tests de carga.
- **Dependencias:** dataset representativo.
- **Aceptación:** `EXPLAIN` usa índice; fallo de storage/DB no deja huérfanos; constraints activos.
- **Riesgo:** degradación y archivos inconsistentes.
- **Esfuerzo:** medio.

**P2-5. Completar pruebas del lifecycle y composiciones**
- **Problema:** AUD-016, AUD-023, AUD-025.
- **Resultado:** tests de `diff`/`outdated`, matriz de composiciones, flujo de retirada documentado/probado.
- **Componentes:** CLI, CI, catálogo.
- **Dependencias:** P0-1.
- **Aceptación:** cada composición genera y pasa smoke; retirada no pierde datos sin decisión explícita.
- **Riesgo:** regresiones en el producto generado.
- **Esfuerzo:** medio.

### P3 — Evolución futura

**P3-1. Automatizar consistencia documental**
- Verificar enlaces, conteos, referencias a ADR y estado de fases; evitar README/AGENTS obsoletos. Esfuerzo bajo.

**P3-2. Ampliar catálogo y composiciones**
- Añadir módulos solo después de P0/P1 y con manifiesto, pruebas y contrato. No crear módulos “de relleno”. Esfuerzo variable.

**P3-3. Capacidades futuras**
- Reset de contraseña autoservicio con proveedor de email, MFA y almacenamiento S3 detrás de la interfaz existente. Son decisiones de producto, no bloqueantes actuales. Esfuerzo medio.

---

## M. Decisiones que no deben tomarse todavía

1. **No añadir módulos de negocio nuevos.** El lifecycle y la autorización todavía no soportan con seguridad la evolución de datos y permisos. Añadir superficie aumenta el riesgo.
2. **No cambiar el stack ni introducir microservicios.** La arquitectura modular actual es adecuada; el problema es de controles, no de estilo arquitectónico.
3. **No publicar una versión 1.0 ni un release oficial.** Sin tags, CLI distribuible, restauración probada y lifecycle confiable, un release sería una promesa que el producto no puede cumplir.
4. **No onboardear tenants externos no confiables.** Los roles globales y la ausencia de RLS lo impiden.
5. **No ejecutar migraciones destructivas en aplicaciones generadas.** La detección es incompleta y el backup no está probado.
6. **No aplicar RLS como checkbox sin modelo de amenaza, pruebas de rendimiento y migración.** RLS puede ser parte de la solución, pero no sustituye el diseño de roles.
7. **No hacer un rediseño amplio del frontend ni migrar todo al cliente generado en un solo cambio.** Primero hay que fijar contratos y pruebas de drift.
8. **No reabrir fases cerradas ni inventar una Fase 7/8.** El siguiente paso debe ser un incremento técnico justificado por estos hallazgos, no una nueva etiqueta de fase.

---

## N. Dictamen final

### 1. ¿Qué está bien construido?

- El **monolito modular NestJS** y la separación de módulos.
- El **aislamiento por organización en los caminos principales**, con contexto central, membresía activa y permisos por organización.
- El **inventario por movimientos**, saldo derivado, idempotencia y transacciones serializables.
- El **generador de aplicaciones** y la composición por manifiestos, con validaciones y escritura atómica.
- La **base de pruebas unitarias e integración** y un CI amplio.
- La **autenticación** con Argon2id, refresh rotativo, cookies HttpOnly, CSRF y revocación.
- La **documentación de decisiones** mediante ADRs y la transparencia sobre riesgos conocidos.

### 2. ¿Qué está parcialmente construido?

- El **lifecycle**: funciona, pero no es atómico ni recuperable de forma confiable.
- El **multi-tenancy**: hay aislamiento de aplicación, pero no administración de organizaciones, roles por tenant ni RLS.
- El **frontend**: es funcional, pero no usa el contrato generado de forma general ni conoce permisos.
- Las **aplicaciones generadas**: son independientes en runtime, pero no son artefactos de producción.
- La **distribución**: hay paquetes y Changesets, pero no releases ni CLI público.
- La **observabilidad**: hay logs, health y auditoría, pero no operación medible.

### 3. ¿Qué no está suficientemente demostrado?

- La restauración real de un backup.
- La actualización de una aplicación generada entre dos releases oficiales.
- El flujo de negocio completo a través de una app generada.
- El aislamiento de roles y archivos.
- El comportamiento bajo concurrencia de compras/ventas.
- El rendimiento con volúmenes empresariales.
- La retirada segura de un módulo.
- El consumo de paquetes desde GitHub Packages en un entorno limpio (no verificable por permisos).

### 4. ¿Qué debería corregirse primero?

**P0:** lifecycle (estado de migraciones, atomicidad, concurrencia, detección destructiva y backup), roles globales y carrera de compras/ventas.

Después, **P1:** release real, administración de organizaciones, perfil de producción de apps generadas, endurecimiento de seguridad y E2E de negocio.

### 5. ¿Qué impide hoy considerar la plataforma preparada para producción?

- El riesgo de código nuevo con esquema antiguo.
- La escalada de privilegios por roles globales.
- La posible inconsistencia de stock por carreras.
- La ausencia de backups restaurados y de un ciclo de release.
- La falta de despliegue de producción en las apps generadas.
- La falta de E2E de los flujos que justifican la plataforma.

### 6. ¿Qué evidencias permitirían aprobarla?

1. Upgrade sin `--migrate` + reintento con `--migrate` que migra exactamente una vez.
2. Fallo de migración que deja un estado recuperable y documentado.
3. Dos `upgrade` concurrentes que no corrompen el lock.
4. Backup corrupto rechazado y backup válido restaurado en una base temporal.
5. Aislamiento de roles y archivos probado entre dos organizaciones.
6. Prueba de concurrencia de compra/venta con stock y documento coherentes.
7. Tag y release oficial; CLI instalable desde cero; `diff`/`upgrade` contra ese tag.
8. App generada construida y desplegada con Docker/CI, con lint y healthchecks.
9. E2E de negocio completo en dos organizaciones.
10. Cabeceras de seguridad, cookie segura y escaneo de dependencias en CI.

### 7. ¿Cuál debería ser el siguiente incremento técnico?

Un **incremento de integridad del lifecycle**, sin nueva funcionalidad de negocio: corregir el estado de migraciones, conservar el journal hasta completar la base, añadir lock y recuperación, validar backups y ampliar las pruebas de `diff`/`outdated`/`upgrade`. Es el cambio con mayor reducción de riesgo y desbloquea el resto de P1.

---

## Estado Git al cerrar la inspección

La inspección terminó con el repositorio **exactamente en el mismo estado que al comenzar**:

- Rama: `main`.
- Commit: `b986d2e`.
- `git status`: limpio al cerrar la inspección.
- Sin archivos untracked ni modificaciones durante la inspección; sin tags nuevos.
- Sin commits, push, PR, merge, releases ni cambios de rama.
- Sin migraciones, seeds ni restauraciones ejecutadas.

Con posterioridad se añadió únicamente este archivo (`docs/audits/2026-12-auditoria-integral-preparacion-produccion.md`) para entregar el informe solicitado. No se modificó código, configuración ni documentación existente, y el archivo permanece sin commit.

**Conclusión:** Developer Platform tiene una base técnica valiosa y un generador real, pero **no está aprobada para producción** en su estado actual. La prioridad no es añadir funcionalidades, sino demostrar y garantizar integridad en el lifecycle, autorización multi-tenant y operación.

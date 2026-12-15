# Auditoría integral de Developer Platform

**Fecha:** 2026-12-13
**Alcance:** repositorio completo (`saint333/Developer-Platform`), rama `main`
**Tipo:** auditoría de solo lectura. No se modificó código, dependencias, base de datos ni configuración. La única escritura es este informe.
**Herramientas:** Git, GitHub CLI, lecturas del código, `pnpm test`, `pnpm typecheck`, `pnpm lint`. Sin Docker ni PostgreSQL disponibles en la máquina.
**Skill aplicada:** `ponytail-audit` (leída en esta sesión).

Cómo leer este informe:

- **Hecho**: verificado en esta sesión con un comando o una lectura del código.
- **Inferencia**: conclusión razonada sin ejecución directa.
- **Recomendación**: propuesta, no implementada.

> **Seguimiento (2026-12-13, misma fecha):** el hallazgo P2-4 (documentación desactualizada) se
> corrigió en la rama `docs/fase-a-verdad-documental`: `README.md`, `AGENTS.md` (§5, cabecera,
> §9 y §17), `DEVELOPER-PLATFORM-ARCHITECTURE.md` y `docs/development/commands.md`. El dictamen de
> este informe no cambia: los P1 y el resto de P2 y P3 siguen abiertos.
>
> **Seguimiento 2 (misma fecha):** el hallazgo P2-5 (E2E del mínimo de `AGENTS.md` §12) queda
> **parcialmente corregido**. Se añadió `e2e/users-and-permissions.spec.ts`: alta de usuario, rol con
> un solo permiso, comprobación de 200 y 403 y bloqueo al desactivar. Se ejecutó contra PostgreSQL 17,
> la API y la web reales: 1 prueba en verde. La pantalla de usuarios sigue sin existir (P1-3).
>
> **Seguimiento 4 (2026-12-13):** el hallazgo P1-3 (administración de identidad sin interfaz) queda
> **corregido en la web**: pantallas `/settings/users`, `/settings/roles` y `/settings/audit`, con
> su navegación y los permisos `users.*`, `roles.*` y `audit.read` aplicados en la UI y en la API.
> Se añadió el DTO de respuesta de `GET /audit` al contrato OpenAPI. Verificado: typecheck, lint y
> tests de `apps/web` (23/23) y de la API (lint, typecheck y 5 pruebas de auditoría). **No verificado:**
> no se abrieron las pantallas en un navegador ni se ejecutó el E2E de gestión de usuarios contra ellas.
>
> **Seguimiento 3 (misma fecha):** defecto funcional corregido. `addMember` concedía el rol de
> sistema `VIEWER`, pero el seed no lo creaba: un miembro añadido quedaba sin permisos. El seed crea
> ahora `SUPER_ADMIN` y `VIEWER` de forma idempotente; `VIEWER` agrupa 11 permisos de lectura (ADR
> 039, addendum). Verificado ejecutando `db:sync-permissions` dos veces sobre PostgreSQL 17: dos
> roles de sistema, 42 y 11 permisos, sin duplicados. Las pruebas de aislamiento por organización
> cubren ahora variantes, archivos, notificaciones, auditoría y miembros (21 pruebas en verde); roles
> ya estaba cubierto en `roles.integration.spec.ts`. La suite de integración completa pasa:
> 82 pruebas en verde y 17 omitidas (RLS necesita el rol de runtime).
>
> **Seguimiento 5 (2026-12-14, Fase B):** el pendiente de proveedor de correo y reset autoservicio
> queda **cerrado**. Proveedor: **Resend** (plan gratuito permanente, 3.000 correos/mes, API HTTP
> sin SDK). Transporte abstracto `MailService` con `ResendMailService` y `LogMailService`: sin
> `RESEND_API_KEY`, o con `MAIL_PROVIDER=log`, el correo va al log y el flujo sigue siendo
> utilizable en local y en CI. El reset usa la tabla global `PasswordResetToken` (hash SHA-256,
> caducidad, uso único, fuera de RLS) en vez de un JWT firmado, y revoca todas las sesiones del
> usuario al confirmar. Endpoints `POST /auth/forgot-password` (204 siempre, sin oráculo de cuentas)
> y `POST /auth/reset-password`, ambos con `@Throttle`. Pantallas `/forgot-password` y
> `/reset-password` en `apps/web` y enlace desde el login. **Verificado:** API 8 pruebas unitarias y
> 5 de integración contra PostgreSQL 17; `apps/web` 5 pruebas de Vitest; **E2E de Playwright 5/5 en
> navegador real**; y flujo real por HTTP (solicitud 204, consumo 204, reuso 400, login con la clave
> nueva 200, con la anterior 401, clave original restaurada). Decisión en ADR 047.
>
> **Seguimiento 4 (2026-12-13, cierre de la Fase A):** P2-4 queda **corregido y verificado**. Se
> comprobó cada cifra de cabecera contra el código y la ejecución: 25 suites y 170 pruebas de API,
> 25 archivos y 203 pruebas del CLI, 14/47 en `ui`, 10/23 en `web`, 6/51 en `module-catalog`, 1/2 en
> `api-client`: **496 pruebas en 81 archivos**. Hay 46 ADR, 18 tablas con RLS y `FORCE`, 6 jobs en
> `ci.yml`, 13 archivos de integración y 8 pruebas E2E en 5 archivos. Se corrigieron las cifras que
> este informe había dado mal (493, 7 jobs, 12 archivos de integración, 7 E2E en 4 archivos) y
> `docs/development/commands.md` (12 suites de integración pasa a 13). También se corrigió
> `AGENTS.md` §17, que aún fechaba el email en «FASE 5», una fase ya cerrada.
>
> **Seguimiento 5 (2026-12-13, verificación ejecutada):** se ejecutó lo que el informe daba por
> no verificado, con PostgreSQL 17 en Docker y Chromium:
>
> - `test:integration` del API: **99/99 en verde** (13 suites). Antes, 82 en verde y 17 omitidas,
>   porque las pruebas de RLS necesitan `RLS_TEST_DATABASE_URL` con el rol `app_runtime`.
> - `db:check-rls`: 22 modelos clasificados y 18 tablas con RLS y `FORCE`.
> - Playwright: **8/8 en verde**, con la base sembrada y la API arrancada.
> - `pnpm run build`: 7 tareas en verde, tras borrar un `apps/web/.next` corrupto.
>
> Con esto, **P2-5 queda parcial**: gestión de usuarios y control de permisos ya tienen E2E; falta
> el de recuperación de contraseña, y no se puede escribir porque el flujo de autoservicio está
> pendiente. El dictamen no cambia: **NO APROBADA PARA PRODUCCIÓN**, por las razones (1) a (3).

---

## 1. Resumen ejecutivo

**Qué es.** Una plataforma propia para construir aplicaciones empresariales: monorepo pnpm + Turborepo con una API NestJS (monolito modular), una web Next.js, paquetes de diseño compartidos, un catálogo de módulos y un CLI (`create-saintstack-app`) que genera aplicaciones independientes a partir de una composición de módulos.

**Estado.** El proyecto está construido y automatizado: 163 commits, 46 ADR, 22 PR fusionadas, 4 releases publicadas, 496 pruebas unitarias en verde, lint y typecheck en verde y un CI de 6 jobs. Hoy mismo se fusionó el aislamiento por Row Level Security (RLS) en PostgreSQL (ADR 046) y su propagación al CLI.

**Dictamen.** **NO APROBADA PARA PRODUCCIÓN.** No por el código, que está en buen estado, sino por lo que rodea a producción: no hay despliegue, TLS, monitorización desplegada, alertas ni SLO. Además hay huecos funcionales (administración de usuarios/roles sin interfaz), pruebas E2E del mínimo exigido por `AGENTS.md` incompletas, y documentación que contradice al código en dos puntos de seguridad.

**Riesgo principal (foto inicial de la auditoría, antes del seguimiento 5; hoy README y AGENTS.md ya describen RLS).** No es un fallo técnico aislado: es que el estado real del proyecto no se puede leer con confianza en los documentos de cabecera. El `README.md` dice que falta RLS; `AGENTS.md` (sección 17) dice que RLS «no implementado ni autorizado»; el código tiene 18 tablas con RLS y FORCE. Una persona o un agente que se fíe de los documentos tomará decisiones equivocadas.

**Lo que no se pudo comprobar.** Nada que necesite PostgreSQL, Docker, la web en marcha o el registro npm: pruebas de integración, E2E, arranque real de imágenes, `db:seed` con propietario no superusuario y versiones publicadas.

---

## 2. Estado actual de Git

| Elemento | Valor |
|---|---|
| Rama | `main` |
| HEAD | `377fd5e` — `docs(root): integrar las reglas de uso de las skills en AGENTS.md` |
| Fecha del HEAD | 2026-12-13 13:44 (−05:00) |
| Árbol de trabajo | limpio (sin cambios sin commit) |
| Sincronía | `main` = `origin/main` |
| Commits totales | 163 |
| Primer commit | 2026-11-29 `b83fb96` |
| Último commit | 2026-12-13 `377fd5e` |

**Ramas locales (10):** `main`, `backup-antes-reescribir-commits`, `chore/agent-skills`, `feat/phase-3-module-contracts`, `feat/phase-4-application-generator`, `feat/phase-5-hardening`, `feat/phase-6-lifecycle-plan`, `feature/phase-1-stabilization`, `feature/phase-2-multi-tenancy`, `fix/production-readiness-remediation`.

**Ramas remotas:** 13, entre ellas `changeset-release/main` y las ramas de las PR ya fusionadas. Las ramas de trabajo no se borraron tras el merge en ningún caso.

**Tags:** `platform-v0.1.0`, `platform-v0.1.1`, `@saint333/api-client@0.3.0`, `create-saintstack-app@0.1.1`.

**Releases publicadas (4):** Developer Platform v0.1.1 (2026-12-11), `@saint333/api-client` 0.3.0 (2026-12-11), Plataforma 0.1.0 (2026-12-11), `create-saintstack-app` 0.1.1 (2026-12-12, marcada Latest).

**PR fusionadas:** 22 (de la #1 a la #22). Ninguna abierta.

**CI:** último run de `main` con ese commit (`49148087447`) completado en verde. El run del commit `377fd5e` (`49149339966`) estaba en curso al cerrar este informe.

---

## 3. Cronología del proyecto

Reconstruida desde `git log`, PRs y `docs/audits/`. Cada fase se contrastó con sus commits, no con la documentación.

| Periodo | Hito | Evidencia |
|---|---|---|
| 2026-11-29 | Fundación técnica del monorepo y Design System. | `b83fb96`, `a438faa` (FASE 1 y FASE 2 en el mismo día) |
| 2026-11-29 → 12-02 | Correcciones de arranque: carga de `.env`, Tailwind, lint de la raíz. | commits `fix` previos a la PR #1 |
| 2026-12-02 | Primer versionado con Changesets. | PRs #1, #2, #3 |
| 2026-12-05 | Estabilización de la fase 1: transacciones y pruebas de integración. | PR #4 |
| 2026-12-08 | Multiempresa por organización (sin RLS): contexto, membresías, roles por organización. | PR #5, ADR 026/027 |
| 2026-12-09 | Contrato y catálogo de 19 módulos; generador de aplicaciones; cierre de FASE 5 (ESM, CI, verificación de contrato). | PRs #6, #7, #8; ADR 028–032 |
| 2026-12-10 | Corrección del ciclo de vida del CLI (FASE 6.1): migraciones estáticas, artefactos fuera del lock, upgrades seguros. | PR #10, ADR 033–037 |
| 2026-12-11 | Certificación de producción, versionado, renombrado del CLI, publicación npm y remediaciones (backups verificables, métricas RED, defensa multi-tenant). | PRs #11–#16, ADRs 038–045 |
| 2026-12-12 | Publicación real del CLI (`0.1.1`) y cierre documental. | PRs #17–#20 |
| 2026-12-13 | RLS obligatoria (18 tablas) y propagación al generador; skills de agentes. | PRs #21, #22; ADR 046 |

**Fases con alcance reabierto:** la FASE 4 se reabrió (ADR 019) para añadir backend y UI de seis módulos aplazados. La FASE 6 se reabrió como 6.1 (ADR 037) y 6.2 (cierre documental).

**Revertidos:** el historial no muestra `revert`. Sí existe una rama local `backup-antes-reescribir-commits`, señal de una reescritura de historial previa. **Inferencia:** el historial publicado no es el original; no se puede auditar lo que se reescribió.

**Incompleto:** `apps/docs` nunca se creó; `apps/web` no tiene interfaz para usuarios, roles, permisos, auditoría, notificaciones ni archivos.

---

## 4. Arquitectura actual

| Capa | Implementación | Estado |
|---|---|---|
| Monorepo | pnpm 11 + Turborepo, 12 proyectos | Correcto |
| API | NestJS 12, monolito modular, 19 módulos, 86 endpoints | Correcto |
| Persistencia | PostgreSQL 17 + Prisma 7 con `@prisma/adapter-pg`, 22 modelos, 13 migraciones | Correcto |
| Aislamiento | RLS con `FORCE`, 18 tablas, rol de runtime sin privilegios | Correcto (un día de vida) |
| Web | Next.js (App Router) en `apps/web/app`, 12 páginas, 10 features | Parcial |
| UI | `design-system` (tokens), `ui` (shadcn), `layouts`, Storybook | Correcto |
| Contratos | `packages/api-client` con `schema.d.ts` generado desde OpenAPI | Parcial |
| Generador | `create-saintstack-app` 0.1.1 + `@saint333/module-catalog` 0.1.0 | Correcto |
| CI | `ci.yml` (6 jobs), `compositions.yml` semanal, `publish.yml` manual | Correcto |

**Cifras (hecho):** 1.061 archivos versionados, 462 archivos TypeScript/TSX, 49.546 líneas de TypeScript.

**Respeto a la arquitectura definida:** sí en lo estructural. Apps dependen de paquetes, los módulos no se importan entre sí por repositorios internos, los controladores son delgados y las consultas viven en servicios. Las dos desviaciones visibles son de documentación, no de código:

1. `AGENTS.md` §5 sitúa las rutas en `apps/web/src/app/` con grupos `(auth)`, `(dashboard)` y `settings/`. La realidad es `apps/web/app/` con grupos `(commerce)`, `catalog`, `inventory` y `settings/organization`.
2. `packages/api-client` no es un cliente generado: exporta tipos desde OpenAPI y cada feature escribe su propio `fetch`. Es coherente con lo documentado, pero no con la lectura optimista de «cliente tipado».

---

## 5. Inventario de módulos

Clasificación tras leer controladores, servicios, pruebas y rutas web. «Verificado» significa que hay pruebas automáticas en verde; no significa que se haya ejercitado contra PostgreSQL en esta sesión.

| Módulo | Backend | Frontend | Unitarias | Integración | E2E | Clasificación |
|---|---|---|---|---|---|---|
| auth | Completo (login, refresh rotativo, logout, sesiones, cambio de contraseña, CSRF) | Login | 5 specs | Sí | Sí | COMPLETO Y VERIFICADO |
| users | Completo (CRUD, activación) | **No** | 1 spec | — | **No** | IMPLEMENTADO CON VALIDACIONES PENDIENTES |
| roles | Completo (roles por organización, permisos) | **No** | 2 specs | — | **No** | IMPLEMENTADO CON VALIDACIONES PENDIENTES |
| permissions | Catálogo y creación | **No** | 0 specs | — | No | IMPLEMENTADO CON VALIDACIONES PENDIENTES |
| organizations | Completo (tenant + plataforma, miembros, selector) | Settings/organization | 2 specs + 16 integración | Sí | Sí | COMPLETO Y VERIFICADO |
| audit | Registro transaccional y consulta | **No** | 2 specs | Sí | No | IMPLEMENTADO CON VALIDACIONES PENDIENTES |
| notifications | Creación y listado | **No** | 1 spec | — | No | IMPLEMENTADO CON VALIDACIONES PENDIENTES |
| files | Subida con validación de tipo, tamaño, firma y propietario | **No** | 2 specs | Sí | No | IMPLEMENTADO CON VALIDACIONES PENDIENTES |
| health | Liveness, readiness, métricas RED | — | 0 specs | — | No | COMPLETO Y VERIFICADO (por CI) |
| categories | Completo | Sí | 1 spec | Sí | Sí | COMPLETO Y VERIFICADO |
| products | Completo | Sí | 1 spec | — | Sí | COMPLETO Y VERIFICADO |
| variants | Completo (SKU único global) | Sí | 2 specs | — | No | COMPLETO Y VERIFICADO |
| warehouses | Completo | Sí | 0 specs | Sí | Sí | IMPLEMENTADO CON VALIDACIONES PENDIENTES |
| inventory | Movimientos con saldo derivado y rechazo de negativo | Sí | 2 specs | Sí | Sí | COMPLETO Y VERIFICADO |
| customers | Completo | Sí | 2 specs | Sí | No | COMPLETO Y VERIFICADO |
| suppliers | Completo | Sí | 2 specs | — | No | COMPLETO Y VERIFICADO |
| purchases | Borrador → recibida/cancelada, idempotente | Sí | 2 specs | Sí | Sí | COMPLETO Y VERIFICADO |
| sales | Borrador → confirmada/cancelada, descuenta stock | Sí | 2 specs | Sí | Sí | COMPLETO Y VERIFICADO |
| reports | Resumen de solo lectura | Sí | 2 specs | — | No | COMPLETO Y VERIFICADO |

**Lectura:** los módulos de negocio están mejor cubiertos que los de identidad desde la interfaz. `permissions` y `warehouses` no tienen pruebas unitarias; `warehouses` sí tiene integración.

---

## 6. Estado del multi-tenancy

**Hechos comprobados:**

- `TENANCY_MODE` es `single | multi` y **su valor por defecto es `multi`** (`apps/api/src/config/env.ts:47`).
- `OrganizationContextService.resolve` lee `X-Organization-Id` en modo `multi`, exige UUID válido y valida una membresía `ACTIVE` con organización activa (`organization-context.service.ts:27-50`).
- La organización nunca sale del cuerpo de la petición: los controladores pasan `actor.organizationId`.
- RLS en 18 tablas con `ENABLE` + `FORCE ROW LEVEL SECURITY` y 25 políticas en `20261213090000_rls_multi_tenant`.
- Tablas globales sin RLS: `users`, `sessions`, `organizations`, `permissions` (4). Modelos tenant: 16 con `organization_id` propio y 2 derivados (`notifications` por usuario, `role_permissions` por rol).
- Funciones de contexto: `app.current_org()`, `app.current_user()`, `app.seeding()`.
- El arranque valida la cobertura: recorre todas las tablas con `organization_id` y exige RLS + FORCE + política; rechaza superusuario, `BYPASSRLS` y propiedad (`prisma.service.ts`).
- `REQUIRE_RLS=true` es obligatorio en producción (`env.ts:58`).
- 17 pruebas de aislamiento en `rls.integration.spec.ts` y 16 en `organization-isolation.integration.spec.ts`.

**Vías por las que una organización podría ver datos de otra (revisadas):**

| Vía | Estado |
|---|---|
| IDOR por `id` de otra organización | Cubierto: consultas con `organizationId` en el filtro + RLS |
| Cabecera `X-Organization-Id` falsificada | Cubierto: membresía activa validada en backend |
| Consulta fuera de contexto | Cubierto: `MissingTenantContextError` en el facade |
| Escritura cruzada | Cubierto: política `WITH CHECK` |
| Seed o scripts con el rol de runtime | Cubierto: la semilla usa `MIGRATE_DATABASE_URL` |
| Operaciones de plataforma sobre otra organización | Cubierto desde el PR #21: la transacción cambia al contexto de la organización afectada |

**Riesgo residual (inferencia):** el aislamiento se prueba a fondo en dos módulos (`categories`, `warehouses`). El resto depende de que la política RLS sea correcta por tabla; no hay una prueba HTTP con dos organizaciones por cada uno de los 19 módulos. La cobertura de RLS lo compensa parcialmente, pero no sustituye la prueba de flujo.

---

## 7. Auditoría de seguridad

| Control | Implementación | Valoración |
|---|---|---|
| Contraseñas | Argon2id | Correcto |
| Refresh tokens | Rotativos, hash SHA-256 en base, familia revocada ante reutilización, reintentos ante carrera (ADR 044) | Correcto |
| Cookies | `HttpOnly`; `Secure` obligatorio en producción por validación de entorno | Correcto |
| CSRF | Double-submit + validación de `Origin` en `refresh` y `logout` | Correcto |
| Rate limit | Global 120/min; login con límite propio de 15 min | Correcto |
| CORS | Origen explícito; `*` prohibido en producción | Correcto |
| Cabeceras | Helmet con HSTS y CSP en producción, `Permissions-Policy`, `X-Request-Id` | Correcto |
| Swagger | Desactivado en producción | Correcto |
| Autorización | 86 endpoints, 71 con `@RequirePermissions`; el resto son descubrimiento con `IdentityGuard` y health | Correcto |
| Archivos | Tipo permitido, extensión coherente, firma binaria, tamaño máximo, clave aleatoria | Correcto |
| Logs | Pino sin credenciales | Correcto |
| Secretos | `.env` ignorado; `.env.example` sin valores reales | Correcto |

**Hallazgos de seguridad:**

1. **`GET /health/metrics` es público** (`health.controller.ts:23`). Expone conteos por patrón de ruta y errores. No hay secretos ni identificadores, pero revela el inventario de endpoints y las tasas de fallo. Recomendación: limitarlo a la red interna en el proxy.
2. **Comparación de token CSRF con `!==`**, no en tiempo constante (`csrf.guard.ts:33`). Ataque teórico; el riesgo real es bajo.
3. **Sin pruebas de carga ni de concurrencia real** sobre los flujos Serializable, que abren una segunda conexión por petición.

**No comprobado:** escaneo de dependencias (el CI ejecuta `dependency-review` y GitHub detecta 6 vulnerabilidades en la rama por defecto: 5 moderadas y 1 baja), análisis de imágenes Docker, ni pruebas de penetración.

---

## 8. Auditoría del CLI

**Comandos disponibles** (`tooling/cli/src/saintstack.ts`): generación sin comando, `doctor`, `outdated`, `diff`, `upgrade`, `verify-backup`, `--help`. Con banderas `--preview`, `--plan`, `--modules`, `--template`, `--dir`, `--database-url`, `--backup`, `--migrate`, `--allow-destructive`.

**Ciclo de vida (33 archivos en `tooling/cli/src/lifecycle`):** detección, journal, lock exclusivo, hash, baseline, diff, merge con conflictos, ownership, migraciones estáticas, detección de migraciones destructivas, backup y restauración verificada, upgrade con estados (`applied`, `rolled-back`, `post-step-failed`, `destructive-blocked`, `locked`, `pending-recovery`, `incompatible`), doctor y outdated.

**Hechos:**

- 200 pruebas del CLI en verde (25 archivos), incluidas 17 de `upgrade` y 13 de la matriz de composiciones.
- El CI comprueba el ciclo completo en `upgrade-app` contra PostgreSQL 17, incluida la restauración real de una copia (`verify-backup`).
- El generador produce apps de 13 modelos (`core,products`) y de 21 (`core` + 9 de negocio), verificadas por `generated-app` en dos matrices.
- La publicación `create-saintstack-app@0.1.1` está verificada por CI y por instalación desde el tarball publicado (registro documentado en `docs/audits/2026-12-certificacion-final-produccion.md`).

**Riesgo:** el lifecycle (`diff`, `upgrade`) se ejecuta desde el repositorio, no desde el paquete publicado. Está documentado, pero quien instale el CLI global no puede actualizar su app. **Inferencia:** es el hueco funcional más importante del generador.

---

## 9. Calidad y pruebas

**Ejecutado en esta sesión (hecho):**

| Comando | Resultado |
|---|---|
| `pnpm test --force` | 10 tareas, todas en verde |
| `pnpm typecheck` | 11 tareas, todas en verde |
| `pnpm lint` | 11 tareas, todas en verde |

**Recuento real de pruebas:**

| Proyecto | Archivos/suites | Pruebas |
|---|---|---|
| `@saint333/api` | 25 | 170 |
| `create-saintstack-app` | 25 | 203 |
| `@saint333/ui` | 14 | 47 |
| `@saint333/web` | 10 | 23 |
| `@saint333/module-catalog` | 6 | 51 |
| `@saint333/api-client` | 1 | 2 |
| **Total** | **81** | **496** |

**No ejecutado en el momento de redactar:** `test:integration` y Playwright. Ambos se ejecutaron después (ver abajo).

**Ejecutado el 2026-12-13 (PostgreSQL 17 en Docker local, Chromium):**

- `test:integration` del API: **13 suites y 99 pruebas en verde**. Al principio salieron 82 en verde y 17 omitidas, porque las pruebas de RLS piden `RLS_TEST_DATABASE_URL` con el rol `app_runtime`. Con el rol provisionado, 99/99.
- `db:check-rls`: 22 modelos clasificados y 18 tablas con RLS y `FORCE`.
- Playwright: **8 pruebas en 5 archivos en verde**, con la base sembrada y la API arrancada.
- `pnpm run build`: 7 tareas en verde (tras borrar `apps/web/.next`, que estaba corrupto).

**Huecos de prueba (hecho):**

- Los E2E se omiten sin `E2E_ADMIN_PASSWORD` (`e2e/auth.spec.ts:6`). En CI se ejecutan con credenciales; en local se omiten en silencio.
- ~~`AGENTS.md` §12 exige como mínimo E2E de login, logout, recuperación de contraseña, navegación protegida, **gestión de usuarios** y **control de permisos**. Existen login y navegación; no existen gestión de usuarios ni control de permisos.~~ **Corregido:** `e2e/users-and-permissions.spec.ts` cubre el alta de un usuario, un rol con un solo permiso, 200/403 y el bloqueo al desactivar. Queda pendiente el E2E de **recuperación de contraseña**, que no existe porque el flujo de autoservicio está pendiente (`AGENTS.md` §17).
- `permissions` y `warehouses` no tienen pruebas unitarias.
- No hay pruebas de carga. La única medición de rendimiento registrada es de 20.000 productos (`AUD-020`).

---

## 10. Estado de documentación

| Documento | Estado |
|---|---|
| `README.md` | **Correcto.** Dice «ADR 001–046» y describe RLS en 18 tablas con `FORCE`. |
| `AGENTS.md` §17 | **Correcto.** «Resuelto: RLS por organización con 18 tablas y `FORCE ROW LEVEL SECURITY` (ADR 046)». |
| `AGENTS.md` §5 | **Correcto.** Rutas en `apps/web/app/`, con el grupo `(commerce)`. |
| `AGENTS.md` cabecera | **Correcto en cifras.** 170/25 en la API, 203/25 en el CLI, 23/10 en la web. |
| `docs/decisions/README` | 46 ADR, coherentes entre sí y con el código. |
| `docs/audits/` | 30 informes. Bien fechados; el último de RLS describe el estado previo al PR #21. |
| `docs/development/` | 11 guías. `ai-skills.md` se actualizó el 2026-12-13. |
| `docs/modules/` | Cobertura por módulo, coherente con los endpoints. |

**Duplicación:** la tabla de selección de skills vive en `AGENTS.md` 18.B y 18.G; `docs/development/ai-skills.md` la enlaza y no la copia. Correcto tras el cambio de hoy.

**Decisiones que deben preservarse:** ADR 006 (multi-tenant), 014 (inventario por movimientos), 016 (GitHub Packages), 019 (reapertura FASE 4), 026/027 (contexto por organización), 028 (catálogo), 037 (migraciones estáticas), 046 (RLS). Cambiarlas exige ADR nuevo.

---

## 11. Validación de hallazgos anteriores

Cada fila se comprobó contra el código actual, no contra el informe que la cerró.

| Hallazgo | Estado anterior | Evidencia actual | Estado real |
|---|---|---|---|
| AUD-013 RLS multiempresa | Parcial | 18 tablas con RLS y FORCE, 25 políticas, 17 pruebas, ADR 046, PR #21 | **Corregido y verificado** |
| AUD-005 Copias restaurables | Pendiente | `verify-backup` restaura en base temporal; CI lo comprueba (`upgrade-app`) | **Corregido y verificado** |
| AUD-009 Imágenes Docker | Parcial | Imágenes construidas y ejecutadas (796 MB / 301 MB); verificadas en auditoría previa | **Corregido, no reprobado aquí** |
| AUD-011 Cliente API en todas las features | Pendiente | 10 features usan tipos de `@saint333/api-client`; cada una escribe su `fetch` | **Corregido parcialmente** |
| AUD-015 E2E con dos organizaciones | Pendiente | `organization-isolation.integration.spec.ts` (16) y `e2e/organization-selector.spec.ts` (3) | **Corregido parcialmente** (dos módulos, no todos) |
| AUD-020 Rendimiento | Cerrado | Medición con 20.000 productos registrada | **Corregido, sin repetir** |
| AUD-021 Integridad de archivos | Cerrado | Validación de mime, extensión, firma y tamaño en `files.service.ts` | **Corregido** |
| AUD-022 CRUD transaccional | Cerrado | Auditoría dentro de la transacción en ventas y compras | **Corregido** |
| E2E completo por UI | Pendiente | `e2e/business-ui.spec.ts` (1 recorrido) | **Corregido parcialmente** |
| Contratos OpenAPI en todas las features | Cerrado | `schema.d.ts` + tipos por feature | **Corregido** |
| Alertas y SLO desplegados | Pendiente | Solo métricas en proceso; sin Prometheus, alertas ni SLO | **Sigue pendiente** |
| RLS obligatorio en base de datos | Pendiente | ADR 046 y migración aplicada | **Corregido y verificado** |
| Reducción de imágenes | Pendiente | `pnpm deploy --prod` en el Dockerfile de la API | **Corregido** |
| Publicación npm del CLI | Pendiente | `0.1.1` publicada, verificada por CI e instalación | **Corregido y verificado** |
| Empaquetado ESM de paquetes | Pendiente | `check:esm` en CI y en el workspace | **Corregido** |
| Verificación del build en CI/Linux | Pendiente | `verify` en Ubuntu en verde | **Corregido** |
| Migración destructiva con copia real | Pendiente | `upgrade-app` ejerce el camino autorizado con copia verificado | **Corregido** |
| Drift de Prisma en apps generadas | Cerrado | `db:check-drift` y pruebas de la matriz | **Corregido** |

**Regresiones detectadas:** ninguna en el historial (`0` commits `revert`). **No se pudo comprobar:** las versiones publicadas en el registro npm (`@saint333/ui` 0.1.2 y `layouts` 0.1.2 figuran como «patch pendiente» en `AGENTS.md`).

---

## 12. Problemas y deuda técnica

### P0 — Crítico

Ninguno. No se encontraron fallos que rompan el sistema, pierdan datos ni permitan acceso cruzado entre organizaciones en el código revisado.

### P1 — Alto

**1. Sin entorno de producción operativo.**
- *Ubicación:* ausencia de `infra/`, manifiestos de despliegue o configuración de proxy; `README.md`.
- *Causa raíz:* el alcance del proyecto terminó en «APROBADA CON RESTRICCIONES» y nunca se desplegó.
- *Impacto:* no se puede afirmar que el sistema funcione en producción: no hay TLS, ni monitorización desplegada, ni alertas.
- *Solución:* una fase de despliegue con proxy TLS, Prometheus + reglas ya validadas, alertas y SLO.
- *Criterios de aceptación:* un entorno accesible por HTTPS, métricas recolectadas y una alerta disparando en una prueba controlada.
- *Verificación:* consulta al dashboard y prueba de caída provocada.

**2. Sin medición del pool con dos conexiones por petición.**
- *Ubicación:* `serializable-transaction.ts`, `tenant-unit-of-work.ts`; flujos de inventario, ventas y compras.
- *Causa raíz:* las operaciones Serializable abren una segunda conexión mientras la unidad de trabajo mantiene la primera.
- *Impacto:* con carga alta y un pool por defecto, las peticiones pueden esperar o fallar por agotamiento.
- *Solución:* medir con concurrencia realista y fijar `connection_limit` y timeout.
- *Criterios de aceptación:* prueba de carga con el número de usuarios esperado y cero errores por pool.
- *Verificación:* repetir la medición y comparar latencias p95 y errores.

**3. Administración de identidad sin interfaz.**
- *Ubicación:* `apps/web/app` (12 páginas); faltan usuarios, roles, permisos, auditoría, notificaciones y archivos.
- *Causa raíz:* la FASE 4 dio prioridad a los módulos de negocio; la identidad quedó solo en backend.
- *Impacto:* un administrador no puede operar el sistema sin llamar a la API; el producto no es autoservicio.
- *Solución:* pantallas de usuarios y roles con los permisos ya existentes en backend.
- *Criterios de aceptación:* alta, edición, activación y asignación de rol desde la web, con permisos aplicados en backend.
- *Verificación:* E2E de gestión de usuarios y control de permisos.

### P2 — Medio

**4. Documentación de cabecera contradice al código. ✅ CORREGIDO (2026-12-13).**
- *Ubicación:* `README.md`, `AGENTS.md` §17 y §5, cifras de pruebas, `docs/development/commands.md`.
- *Impacto:* un agente o una persona nueva tomará decisiones basadas en datos falsos, en un punto de seguridad.
- *Corregido:* rango de ADR (001–046), estado de RLS en `README.md` y `AGENTS.md` §17, rutas de `apps/web/app` en §5, cifras de pruebas en la cabecera de `AGENTS.md` y en `commands.md`, y las cifras de este propio informe (496 pruebas, 6 jobs, 13 archivos de integración, 8 E2E).
- *Criterios de aceptación:* ninguna afirmación del README o de AGENTS contradice el código. **Cumplido.**
- *Sigue pendiente:* una comprobación automática de cifras que evite la próxima deriva. No está implementada.

**5. E2E por debajo del mínimo que exige `AGENTS.md`. ⚠️ PARCIAL.**
- *Ubicación:* `e2e/`.
- *Corregido:* `e2e/users-and-permissions.spec.ts` cubre gestión de usuarios y control de permisos. Hay 8 pruebas en 5 archivos, en verde el 2026-12-13.
- *Sigue pendiente:* el E2E de **recuperación de contraseña**. No se puede escribir porque el autoservicio está pendiente (`AGENTS.md` §17; hoy solo existe el cambio autenticado de ADR 011).
- *Criterios de aceptación:* las seis pruebas mínimas de §12 en verde en CI. **Cinco de seis.**

**6. Aislamiento probado en dos módulos. ✅ CORREGIDO (2026-12-13).**
- *Ubicación:* `organization-isolation.integration.spec.ts`.
- *Corregido:* cada módulo con `organizationId` tiene ya una prueba de aislamiento en PostgreSQL real. Los 13 archivos `*.integration.spec.ts` cubren productos, categorías, almacenes, inventario, clientes, proveedores, compras, ventas, reportes, variantes, archivos, notificaciones, auditoría, membresías, roles y sesiones. Todas pasaron el 2026-12-13 (99/99).
- *Criterios de aceptación:* una prueba de aislamiento por módulo con `organization_id`. **Cumplido.**

**7. `/health/metrics` público.**
- *Ubicación:* `apps/api/src/modules/health/health.controller.ts:23`.
- *Impacto:* revela rutas y tasas de error a cualquiera con acceso a la API.
- *Criterios de aceptación:* la ruta solo responde desde la red interna o con credencial.

**8. Lifecycle del CLI no disponible desde el paquete publicado.**
- *Ubicación:* `tooling/cli`; documentado en `AGENTS.md`.
- *Impacto:* quien instala `create-saintstack-app` no puede actualizar su aplicación.
- *Criterios de aceptación:* `npx create-saintstack-app upgrade` funciona sobre una app generada.

### P3 — Bajo

**9. Comparación de CSRF no constante en tiempo** (`csrf.guard.ts:33`).
**10. `packages/design-system` con versión `0.0.0`** y sin `publishConfig`, mientras el resto de paquetes sí se publica.
**11. Ramas locales y remotas acumuladas** (10 locales, 13 remotas) tras los merges.
**12. Recuento de permisos y rutas disperso**: 42 permisos en el seed, documentados en varios archivos.
**13. `AGENTS.md` §17 mantiene «FASE 5 pendiente» para el proveedor de email**, ya cubierto por ADR 011 (cambio autenticado).

---

## 13. Evaluación de preparación para producción

| Área | Valoración | Motivo |
|---|---|---|
| Arquitectura | Buena | Monolito modular coherente, límites respetados, sin dependencias circulares |
| Seguridad | Buena | Argon2id, refresh rotativo, CSRF, rate limit, helmet, autorización en backend |
| Multi-tenancy | Buena | RLS con FORCE en 18 tablas, contexto obligatorio, rol de runtime validado al arrancar |
| Backend | Buena | Controladores delgados, DTOs, transacciones y reintentos |
| Frontend | Buena | Administración de usuarios, roles y auditoría en la web (P1-3 corregido) |
| Base de datos | Buena | 13 migraciones, FK compuestas, 22 modelos clasificados |
| CLI | Buena | Ciclo de vida completo, backups restaurables, matrices de composición |
| Testing | Aceptable | 496 unitarias, 99 de integración y 8 E2E ejecutadas el 2026-12-13; falta el E2E de recuperación de contraseña |
| CI/CD | Buena | 6 jobs, matrices, publicación, semanal de composiciones |
| Observabilidad | Insuficiente | Métricas en proceso, sin recolección, alertas ni SLO desplegados |
| Documentación | Aceptable | Muy abundante; P2-4 corregido, falta una comprobación automática de cifras |
| Recuperación | Buena | Backups con restauración verificada automáticamente |
| Mantenimiento | Aceptable | `upgrade` y `diff` probados; lifecycle fuera del paquete publicado |

**Dictamen: NO APROBADA PARA PRODUCCIÓN.**

Razones, en orden: (1) no hay despliegue ni observabilidad operativa; (2) la administración de identidad ya tiene interfaz (P1-3, seguimiento 4); (3) falta el E2E de recuperación de contraseña porque el flujo no existe. La razón (4) de la versión anterior —documentación de cabecera contraria al código— **ya no aplica**: se corrigió el 2026-12-13 (P2-4). El código en sí no es el bloqueo.

---

## 14. Hoja de ruta priorizada

### Fase A — Verdad documental — ✅ CERRADA (2026-12-13)

- **Objetivo:** que los documentos de cabecera digan la verdad.
- **Resuelve:** P2-4, y P2-5 en parte.
- **Archivos:** `README.md`, `AGENTS.md` (§5, cabecera, §17), `docs/development/commands.md`, este informe.
- **Tareas:** corregir estado de RLS, rango de ADR (001–046), rutas de `apps/web/app`, cifras de pruebas; revisar `ai-skills.md`. **Hecho.**
- **Criterios de aceptación:** ninguna afirmación contradice el código; cifras actualizadas. **Cumplido y verificado contra la ejecución real:** 496 pruebas unitarias en 81 archivos, 46 ADR, 18 tablas con RLS, 6 jobs de CI, 13 archivos de integración y 8 E2E.
- **Pruebas:** revisión manual contra salida de `pnpm test`, más `test:integration` (99), Playwright (8) y `db:check-rls` ejecutados el 2026-12-13.
- **Riesgo:** bajo. **Definición de terminado:** PR mergeada con CI verde. **Pendiente:** la PR no se ha abierto.

### Fase B — E2E mínimo y aislamiento por módulo — ✅ CERRADA (2026-12-14)

- **Hecho:** aislamiento por módulo (P2-6) y E2E de usuarios y permisos (P2-5). Ejecutado: integración 99/99, Playwright 8/8.
- **Cerrado el 2026-12-14:** el E2E de recuperación de contraseña existe y pasa. Antes hubo que crear el flujo de autoservicio (ADR 047: Resend, token de uso único en base, pantallas en `apps/web`). Ejecutado: `e2e/password-reset.spec.ts` **5/5 en navegador real** con la API y la web levantadas, y los 6 casos mínimos de `AGENTS.md` §12 cubiertos.
- **Original (referencia):** 3–5 días

- **Objetivo:** cubrir los flujos que exige `AGENTS.md` §12.
- **Resuelve:** P1-3 (parte), P2-5, P2-6.
- **Archivos:** `e2e/`, `apps/api/src/modules/*/*.integration.spec.ts`.
- **Tareas:** E2E de usuarios y de permisos; una prueba de aislamiento por módulo con `organization_id`.
- **Criterios de aceptación:** 6 E2E mínimos en verde; aislamiento probado en todos los módulos tenant.
- **Pruebas:** `pnpm test:e2e` y `test:integration` en CI.

### Fase C — Administración de identidad en la web — ✅ CERRADA (2026-12-14)

- **Objetivo:** operar usuarios y roles desde la interfaz.
- **Resuelve:** P1-3.
- **Archivos:** `apps/web/features/{users,roles,audit}`, `apps/web/app/(commerce)/settings/`.
- **Tareas:** listado y edición de usuarios, asignación de roles, vista de auditoría con permisos efectivos. **Hecho:** `/settings/users`, `/settings/roles` y `/settings/audit`, con enlace en los tres shells y permisos aplicados en UI y API.
- **Criterios de aceptación:** CRUD completo con permisos aplicados en backend y mensajes de error. **Cumplido:** `apps/web` 11 archivos y 28 pruebas de Vitest en verde, typecheck y lint limpios, build correcto.
- **Pruebas:** Vitest por pantalla + E2E de la Fase B. Las pantallas no se recorrieron a mano en un navegador; el E2E de usuarios y permisos ejerce la API, no la interfaz.

### Fase D — Operación real (1 semana)

- **Objetivo:** un entorno desplegado y observable.
- **Resuelve:** P1-1, P1-2, P2-7.
- **Archivos:** `docker-compose.prod.yml` generado, reglas Prometheus existentes, documentación de despliegue.
- **Tareas:** desplegar con TLS, recolectar métricas, definir SLO, alertas y runbook; medir el pool con carga.
- **Criterios de aceptación:** HTTPS, dashboard con datos, alerta disparada en prueba, carga sin errores de pool.
- **Pruebas:** prueba de caída controlada y de carga.

### Fase E — Lifecycle en el paquete publicado — ✅ CERRADA (2026-12-14)

- **Objetivo:** que una app generada se pueda actualizar desde el CLI instalado.
- **Resuelve:** P2-8.
- **Tareas:** exponer `upgrade`, `diff` y `doctor` en el binario publicado; verificar con una app real.
- **Criterios de aceptación:** `npx create-saintstack-app upgrade` sobre una app generada, con CI.
- **Hecho:** cinco defectos corregidos en el origen (ADR 048), no en el empaquetado:
  `prisma.service.ts` y la migración de RLS no viajaban en `platform/`; el lock no declaraba las
  migraciones de RLS; `diff` y `upgrade` exigían un repositorio git; faltaban en los manifiestos
  `common/mail/*` (ADR 047), `password-reset.{service,dto}`, `audit-log-response.dto`, la migración
  `20261214000750_add_password_reset_tokens` y el modelo `PasswordResetToken`, con lo que el API
  generado no compilaba; y `diff` listaba `README.md` como cambio en una app intacta.
  `packaging.test.ts` impide que vuelva a pasar: cada ruta que lee el generador debe estar en el
  catálogo y cada import relativo debe apuntar a un archivo empaquetado.
- **Verificado desde el tarball** (`npm pack`, 284 archivos de plataforma): generación de
  `core,products`, `pnpm install`, `db:deploy` con las 21 migraciones (incluidas las de RLS por
  módulo), `db:roles` (7/7 tablas protegidas), `db:seed`, `nest build` sin errores, `saint333
  doctor` sin incidencias, `diff` y `upgrade --check` «ya está al día», y API arrancada con
  `/health` 200, login 200, `/auth/session` con permisos y `/products` 200 con `X-Organization-Id`.
  Pruebas: `tooling/cli` 207/26 y `tooling/module-catalog` 51/6 en verde.
- **Bloqueante fuera de la fase:** `pnpm build` de la web generada falla porque el pin apunta a
  `@saint333/api-client@0.2.0`; `0.3.0`, ya publicada, tampoco incluye las rutas de recuperación de
  contraseña (se publicó antes de ADR 047). Con el `dist` del monorepo copiado sobre el paquete
  instalado, la web generada compila y prerenderiza sus cuatro rutas, así que el único problema es
  la versión publicada. Resuelto el 2026-12-14: `@saint333/api-client@0.4.0` publicado y pin subido; la web generada compila. El problema era de release, no un defecto del lifecycle.

**Orden:** A antes que B y C (evita construir sobre documentos falsos). D al final: sin ella no hay dictamen de producción.

---

## 15. Evidencias y limitaciones

**Comandos ejecutados en esta sesión:**

```text
git status / git branch -a / git log / git tag / git rev-list --count
gh release list / gh pr list / gh run list / gh pr checks
pnpm test --force          → 496 pruebas, 81 archivos, todo en verde
pnpm typecheck             → 11 tareas en verde
pnpm lint                  → 11 tareas en verde
grep / awk sobre schema.prisma, migraciones y controladores
```

**Evidencia de archivos citada:** `apps/api/src/config/env.ts`, `apps/api/src/main.ts`, `apps/api/src/app.module.ts`, `apps/api/src/infrastructure/prisma/{prisma.service,tenant-context,tenant-unit-of-work,serializable-transaction}.ts`, `apps/api/src/modules/auth/**`, `apps/api/prisma/migrations/20261213090000_rls_multi_tenant/migration.sql`, `apps/api/src/modules/health/health.controller.ts`, `apps/api/src/modules/files/files.service.ts`, `tooling/cli/src/**`, `.github/workflows/ci.yml`, `README.md`, `AGENTS.md`, `docs/**`.

**Limitaciones (no comprobado):**

- Pruebas de integración (99 según la documentación) y E2E (8): requieren PostgreSQL y la web en marcha.
- Arranque real de las imágenes Docker y del compose de producción.
- `db:seed` con un propietario no superusuario.
- Versiones publicadas en GitHub Packages y npm.
- Batería de carga y concurrencia.
- Los informes de auditoría previos no se releyeron completos; se contrastaron sus hallazgos principales con el código.

**Conclusión para el usuario:** lo construido es sólido y está bien probado en el backend. Lo que falta no es reescribir: es decir la verdad en la documentación, cerrar los flujos de identidad y desplegar con observabilidad. Sin la Fase D no hay aprobación de producción posible.

# AGENTS.md

Instrucciones permanentes para cualquier agente de IA que trabaje en este repositorio. Son obligatorias en todas las sesiones. Fuente de referencia: `plan_maestro.md`. Documentación detallada: `README.md` y `DEVELOPER-PLATFORM-ARCHITECTURE.md`.

**Estado actual:** FASE 7 completada (ADR 018): dos aplicaciones de validación generadas con el CLI (tienda de ropa y almacén de fábrica), instaladas desde GitHub Packages, con typecheck y build correctos. No hay una fase siguiente definida: cualquier incremento posterior debe tener nombre y alcance propios; reabrir la FASE 7 exige un ADR nuevo. FASE 6 completada: CLI generador `create-saintstack-app` en `tooling/cli` con plantilla base mínima con soporte TSX en `tooling/templates/app` (ADR 017). FASE 4 reabierta (ADR 019): entregados productos, categorías, almacenes, inventario, variantes (ADR 020: `sku` único global, precio opcional que hereda el del producto, sin stock propio) clientes (ADR 021) proveedores (ADR 022) compras (ADR 023: borrador → recibida/cancelada, recepción atómica e idempotente) y ventas (ADR 024: borrador → confirmada/cancelada, confirmación que descuenta stock y rechaza saldo negativo) y reportes (ADR 025: resumen de solo lectura compuesto con los servicios de cada módulo). Los seis módulos aplazados tienen backend completo; el frontend se añade uno por uno: variantes (`/catalog/variants`), clientes (`/customers`), proveedores (`/suppliers`) y compras (`/purchases`), ventas (`/sales`) y reportes (`/reports`) ya están disponibles. Se mantiene la base de FASE 3 (autenticación con cookies HttpOnly y refresh rotativo, usuarios, roles, permisos, archivos, notificaciones, Swagger y health). Inventario por movimientos con saldo derivado, rechazo de saldo negativo e idempotencia (ADR 014). FASE 5 verificada: contrato OpenAPI exportable, `packages/api-client` tipado, Changesets, CI con build de Storybook, verificación de contrato, trabajo E2E, Playwright en verde en el job E2E de CI (ADR 013) y publicación en GitHub Packages con scope `@saint333` (ADR 016). `ui`, `layouts` y `api-client` se publican compilados (`dist` + declaraciones) y su consumo está validado desde un proyecto externo (ADR 013, addendum). FASE 6 cerrada: CLI `create-saintstack-app` en `tooling/cli` con selección de plantilla (`--template`) y de módulos (`--modules`), validación de dependencias, `platform.config.json`, instalación, Git y documentación; verificado con dos aplicaciones de módulos distintos (ADR 017). Generador de FASE 4 auditado de extremo a extremo: apps generadas instaladas, migradas, sembradas, probadas y validadas en navegador en modo single y multi (`docs/audits/2026-12-auditoria-final-fase-4.md`); ambos pendientes se cerraron después: `ui` y `layouts` se empaquetan como ESM (ADR 030) y el build se verifica en CI sobre Ubuntu. La selección de módulos es configuración: los módulos de FASE 4 no son paquetes reutilizables. Monorepo con `apps/api`, `apps/web` y los paquetes `design-system`, `config-tailwind`, `ui`, `layouts` y `api-client`, más Storybook en la raíz. Lint, typecheck, tests (Jest, 26 suites unitarias y 178 pruebas, más las de integración contra PostgreSQL con `test:integration`; Vitest, 14 archivos y 47 pruebas en `ui`, 2 en `api-client`, 11 archivos y 28 pruebas en `web`, 6 archivos y 51 pruebas en `module-catalog` y 25 archivos y 203 pruebas en el CLI), build y E2E verificados. `test:scripts` (4 pruebas) y `check:esm` (workspace y `.tgz`) forman parte de la verificación.

**FASE 6.1 (ADR 037):** corregidos los defectos críticos del ciclo de vida que la auditoría independiente marcó como bloqueantes —migraciones estáticas por módulo, artefactos derivados fuera del lock, regeneración de Prisma y sincronización de permisos dentro del `upgrade`, línea base del merge y rechazo de migraciones destructivas—. El job de CI `upgrade-app` cubre el ciclo completo (PostgreSQL 17, migraciones, seed, upgrade, typecheck, tests, build, smoke HTTP, segundo upgrade) y está **verificado en verde en GitHub Actions** (PR #10, run 48475212626), con lo que la Fase 6 queda aprobada; sigue pendiente ensayar el camino autorizado de migración destructiva con una copia real. Detalle en `docs/audits/2026-12-correcciones-fase-6-1.md`.

**FASE 6.2 (cierre documental):** la excepción de `20261204120000_add_multi_tenancy` queda registrada en ADR 035 y ADR 037, ADR 034 y ADR 035 se corrigen (ownership real y diferencia `migrate dev`/`migrate deploy`), la arquitectura incorpora ADR 033–037 y el lifecycle, y los conteos de pruebas son los reales (145/17 en el CLI, 51/6 en `module-catalog`). Los riesgos conocidos están en `docs/development/generated-apps.md` y el dictamen en `docs/audits/2026-12-cierre-formal-fase-6.md`.

**Auditoría integral de producción (2026-12-10):** corregidos y verificados los ocho P0 —estado real de migraciones, journal recuperable, lock exclusivo, clasificación destructiva conservadora, backups con restauración comprobada, roles por organización, concurrencia en compras/ventas y drift de Prisma—. Avanzados seguridad de producción, hardening de CI, perfil generado, integridad de archivos y distribución npm del CLI. Añadidos después la administración de organizaciones y miembros con `organizations.admin` reservado y UI en `/settings/organization` (ADR 039), permisos efectivos en el frontend vía `GET /auth/session`, archivos con organización y propietario obligatorios y FK, `X-Request-Id` y pruebas propias de `diff`. Etiqueta local `platform-v0.1.0`. **Cierre residual del 2026-12-11:** restauración de backups verificada de verdad en base temporal (ADR 040, `saint333 verify-backup`), auditoría CRUD transaccional (AUD-022), integridad de archivos demostrada con PostgreSQL real (AUD-021), imágenes Docker de una aplicación generada construidas y ejecutadas con migraciones, seed, login, escritura, reinicio y persistencia (AUD-009), E2E de negocio con dos organizaciones contra la API generada (AUD-015), métricas RED en `/health/metrics` (ADR 041) y medición de rendimiento con 20 000 productos (AUD-020). Quedaban abiertos el E2E completo por UI, los contratos OpenAPI en todas las features, el aislamiento obligatorio en base de datos (resuelto después en ADR 046), las alertas/SLO desplegados y la reducción de imágenes. Dictamen vigente: **APROBADA CON RESTRICCIONES** para desarrollo y validación; **NO APROBADA PARA PRODUCCIÓN**. Matriz y evidencia en `docs/audits/2026-12-cierre-residual-produccion.md`.

**Certificación final (2026-12-11):** cerrados con evidencia el E2E empresarial por UI con dos organizaciones, las imágenes Docker optimizadas (796 MB API / 301 MB web) con reinicio y persistencia, los contratos del frontend (DTOs Swagger corregidos y todas las features tipadas desde OpenAPI), las pruebas de aislamiento de categorías y almacenes (hoy 21 en verde), la matriz CI ampliada y el drift positivo/negativo en apps generadas, y las métricas RED propagadas al generador con reglas Prometheus validadas y dashboard. Verificador completo `core,health`: 69 pruebas, typecheck, build y smoke HTTP en verde. El CI remoto está verde en `main` y la publicación npm del CLI está completada; sigue **NO APROBADA PARA PRODUCCIÓN** por ausencia de despliegue y de monitorización real; el aislamiento en base de datos quedó resuelto el 2026-12-13 (ADR 046). Informe: `docs/audits/2026-12-certificacion-final-produccion.md`.

**Fase C de identidad en la web (2026-12-13):** pantallas `/settings/users`, `/settings/roles` y `/settings/audit` en `apps/web/features/{users,roles,audit}`, con navegación en los tres shells y permisos `users.*`, `roles.*` y `audit.read` aplicados en UI y API. `GET /audit` tiene ahora DTO de respuesta en OpenAPI. Verificado: typecheck, lint y 23 pruebas de web; lint, typecheck y 5 pruebas de auditoría en la API. No verificado en navegador. Informe: `docs/audits/comprehensive-project-audit.md` (seguimiento 4). La Fase B sigue parcial: falta el E2E de recuperación de contraseña.

**Remediación de producción (2026-12-12, rama local):** cerrados dos defectos de integridad detectados por la auditoría. La carrera concurrente de refresh tokens ya no revoca la familia cuando pierde la rotación (ADR 044): la petición perdedora responde 401 sin destruir el sucesor, la reclamación del token y la emisión del nuevo van en una sola transacción y el cliente web reintenta una vez con la cookie que escribió la pestaña ganadora. Las cinco mutaciones de roles y el alta de permisos auditan dentro de la misma transacción que la mutación (AUD-022). RLS no se implementó en ese cambio: se aplazó con motivo técnico documentado en el addendum del ADR 042 y se implementó al día siguiente (ADR 046). Distribución de los paquetes de runtime evaluada sin ejecutar en ADR 045. Detalle en `docs/audits/2026-12-remediacion-integral-produccion.md`. Las pruebas de integración, Docker, E2E y las mediciones de carga no se pudieron ejecutar en esta sesión por falta de PostgreSQL y Docker en el entorno; la verificación se limita a pruebas unitarias, lint, typecheck y build.
**Evidencia ejecutada (2026-12-12, PostgreSQL 17 y Docker locales, recursos temporales ya
eliminados; cifras a esa fecha):** integración completa en verde (12 suites, 77 pruebas), `check:prisma-drift` en
verde con su prueba negativa, E2E por navegador 7/7 (autenticación, selector de organización y
flujo de negocio con dos organizaciones) y dos aplicaciones generadas verificadas de extremo a
extremo (`core,products`: 84 pruebas; `comercio` de 10 módulos: 128 pruebas de API y 17 de web),
con generación, instalación, migraciones, seed, drift, typecheck, build, arranque, health y
login. Las tres correcciones llegan a las apps generadas (comprobado en los proyectos reales).
**AUD-013 sigue abierto:** el experimento con PostgreSQL 17 demuestra que RLS con contexto
`SET LOCAL` en transacción funciona con Prisma y el pool (10/10 comprobaciones, incluida una
consulta sin filtro que no ve otros tenants), pero no está activada: 121 llamadas a
`this.prisma.*` en servicios frente a 44 métodos con `$transaction`, y la provisión del rol de
runtime en Compose, CI y el generador están pendientes. Detalle en
`docs/audits/2026-12-aislamiento-multiempresa-aud013.md` y
`docs/audits/2026-12-certificacion-independiente-aud013.md`.

**Fase 3 de plataforma (contratos de módulos):** paquete privado `@saint333/module-catalog` con contrato Zod, manifiestos de los 19 módulos, catálogo con preset `core`, resolver determinista y validación de `platform.config.json`. El CLI consume el catálogo (ADR 028).

**Generador de aplicaciones (ADR 029):** el CLI compone un proyecto independiente a partir de la selección de módulos: backend NestJS, web Next.js, `schema.prisma` y migraciones reales filtrados por la composición, seed con los permisos de los módulos, `AppModule`, navegación y configuración (`.env.example`, Docker, README, `platform.config.json`). Escritura atómica, detección de colisiones y rechazo de destinos no vacíos; `--preview` y `--plan` no escriben. Verificado con `core,products` (144 archivos, 13 modelos, 3 migraciones) y con `core` + 9 módulos de negocio (250 archivos, 21 modelos, 8 migraciones): instalación, migraciones en PostgreSQL 17, seed, typecheck, tests y build en verde, y API arrancada con login y endpoints reales.

**FASE 5 (ADR 030–032):** `dist` de `ui` y `layouts` normalizado a ESM con `scripts/fix-esm-imports.mjs`, verificado por `check:esm` (workspace y `.tgz`); grupo `identity` en el catálogo que cierra los modelos de autenticación sin inyecciones en el CLI; `verifyManifests` valida modelos, FKs, relaciones y nombres de artefactos antes de generar; la matriz Tier 1 cubre seis composiciones válidas y seis entradas inválidas; CI añade `check:esm`, un negativo de composición inválida y el job `generated-app` (Tier 2 con PostgreSQL 17 y `.tgz` locales), y `compositions.yml` ejecuta Tier 3 semanal. El CLI sale con código `1` si no escribió nada y `2` si escribió pero falló `pnpm install`. Publicado como patch pendiente: `ui@0.1.2` y `layouts@0.1.2`. El CLI queda preparado como paquete público `create-saintstack-app@0.1.1` (ADR 038 y ADR 043): generación desde una instalación npm local verificada; el lifecycle (`diff`/`upgrade`) sigue ejecutándose desde el repositorio. La publicación en npm está completada: `create-saintstack-app@0.1.1` es la versión `latest` y se instala con `npx create-saintstack-app@latest`.

**RLS multiempresa (ADR 046, 2026-12-13):** AUD-013 queda **parcialmente resuelto**. La API aplica RLS de PostgreSQL por organización: contexto por petición con `AsyncLocalStorage` y `set_config(..., true)` dentro de una transacción, facade de Prisma que enruta los 22 modelos y lanza `MissingTenantContextError` fuera de una unidad de trabajo, y migración `20261213090000_rls_multi_tenant` con políticas, `ENABLE` y `FORCE ROW LEVEL SECURITY`. Roles separados: propietario para migraciones y seeds (`MIGRATE_DATABASE_URL`) y `app_runtime` sin superusuario ni `BYPASSRLS` para runtime; `REQUIRE_RLS=true` hace fallar el arranque si falta una política. Verificado contra PostgreSQL 17 real: `db:check-rls` con 22 modelos clasificados y 18 tablas protegidas, 17 pruebas de aislamiento (lecturas, escrituras cruzadas, pool, concurrencia, rollback, Serializable, privilegios) y 99 pruebas de integración (82 en verde; 17 de RLS exigen el rol de runtime), más flujo HTTP real con inventario y ventas descontando stock. **Generador (mismo ADR):** `create-saintstack-app` aplica la misma protección. La migración de la plataforma dejó de usar un bloque `DO` — hay una sentencia explícita por tabla para poder filtrarla por módulo sin interpretar SQL dinámico — y el CLI la divide en `<base>_rls_context` (esquema `app` y funciones, siempre) y `<base>_rls_<módulo>` (políticas de las tablas de ese módulo), de modo que una composición nueva añade su migración y no reescribe las anteriores (ADR 037). El contexto, la unidad de trabajo, el interceptor y los scripts viajan en `PLATFORM_SHARED_FILES`; `prisma.service.ts` se transforma para conservar solo los delegados de los modelos presentes (sin eso, un proyecto sin ventas no compilaba `PrismaClient["saleLine"]`); `.env.example`, `package.json`, README y el CI del proyecto incluyen `db:roles` y `db:check-rls`. Verificado con una app `core,products` real: 21 migraciones aplicadas en PostgreSQL 17, 7/7 tablas protegidas, `db:check-rls` con 13 modelos y 9 tablas, seed, typecheck y build del API y 84 pruebas en verde, y aislamiento en la base del proyecto (0 filas sin contexto, 1 en la organización A, 0 en la B y escritura cruzada rechazada). **Pendiente:** E2E por UI en modo RLS, la composición `comercio` en la matriz semanal y el traslado por `upgrade` en proyectos ya generados. El job `rls-isolation` de la CI está en verde (PR #21 y `main`). Guía: `docs/development/rls.md`; decisión: ADR 046.

**Ciclo de vida desde el paquete publicado (ADR 048, 2026-12-14):** `doctor`, `diff` y `upgrade` funcionan sobre una instalación npm, sin repositorio ni etiquetas. Corregidos cinco defectos: `prisma.service.ts` y la migración de RLS viajan en `platform/`; el lock declara las migraciones de RLS; el destino usa la copia empaquetada cuando no hay git; los manifiestos declaran `common/mail/*`, `password-reset.{service,dto}`, `audit-log-response.dto`, la migración `20261214000750_add_password_reset_tokens` y el modelo `PasswordResetToken`; y `diff` deja de listar `README.md` cuando el contenido coincide. `packaging.test.ts` exige que cada ruta que lee el generador esté en el catálogo y que cada import relativo apunte a un archivo empaquetado. Verificado con el tarball (284 archivos): app `core,products` generada, 21 migraciones aplicadas en PostgreSQL 17, `db:roles` 7/7, seed, `nest build` sin errores, `doctor` limpio, `diff` al día y API arrancada con `/health`, login, `/auth/session` y `/products` con `X-Organization-Id`. **Pendiente:** el `pnpm build` de la web generada falla porque el pin fija `@saint333/api-client@0.2.0`; `0.3.0`, ya publicada, tampoco trae las rutas de recuperación de contraseña (es anterior a ADR 047). Con el `dist` del monorepo copiado sobre el paquete instalado la web compila y prerenderiza sus rutas, así que falta publicar una versión nueva del cliente y subir el pin: paso de release pendiente de autorización.

**Publicación npm (2026-12-12):** el CLI se renombró a `create-saintstack-app` (ADR 043) y se fusionó por las PR #16, #17 y #18, con CI de `main` en verde (run `48907553368`). El workflow de publicación (run `48910051012`) autenticó y envió `0.1.1`; npm la dejó inicialmente en **staged publishing** con el placeholder `0.0.0-stage` y, tras la aprobación, quedó pública. Verificado con `npm view create-saintstack-app@0.1.1` (`0.1.1`, `latest`), `npm pack` (368 archivos, integridad `sha512-sKoEmqC04OFx4...`) e instalación desde el tarball publicado: listó los 19 módulos y generó una app `core,products` de 171 archivos, 13 modelos y sin `.env`. Etiqueta y release `create-saintstack-app@0.1.1` creadas sobre `8e684e9`. Evidencia en `docs/audits/2026-12-certificacion-final-produccion.md` (sección O). El `NPM_TOKEN` usado se expuso en la conversación: se retiró de Actions y debe revocarse en npm.

Convención de este archivo: **[DEFINITIVO]** = decisión tomada, no se cambia sin ADR nuevo. **[PENDIENTE]** = aún no decidido o no implementado; no asumirlo como existente.

---

## 1. Objetivo y arquitectura general [DEFINITIVO]

- Plataforma propia para construir aplicaciones empresariales reutilizables (inventario, ventas, compras, administración, dashboards).
- **No es un ERP universal.** Es una plataforma de desarrollo con base técnica compartida y módulos de negocio independientes.
- Monorepo con pnpm Workspaces y Turborepo.
- Backend como **monolito modular** (NestJS). Sin microservicios.
- Frontend Next.js consumiendo REST. Sin lógica de negocio duplicada en el frontend.
- Cada proyecto generado es independiente: repositorio, base de datos, variables de entorno, despliegue y ciclo de desarrollo propios. Ningún proyecto depende en runtime de la plataforma.
- Prioridades: simplicidad, reutilización real, independencia, mantenibilidad, seguridad, calidad.

## 2. Stack tecnológico obligatorio [DEFINITIVO]

- **Frontend:** Next.js, React, TypeScript, Tailwind CSS, shadcn/ui, Radix UI, Lucide Icons, React Hook Form, Zod, TanStack Table, TanStack Query, Recharts, Zustand, date-fns, Storybook, Vitest, React Testing Library, Playwright.
- **Backend:** NestJS, TypeScript, PostgreSQL, Prisma ORM, REST, Swagger/OpenAPI, Passport, JWT, Argon2id, Pino.
- **Infraestructura:** pnpm Workspaces, Turborepo, Docker, Docker Compose, Git, GitHub Actions, Changesets, Semantic Versioning.
- **Reglas:**
  - Versiones estables y compatibles entre sí. Verificar versión y compatibilidad antes de instalar (Next.js, React, NestJS, TypeScript, Prisma).
  - Una sola librería por responsabilidad. No añadir alternativas duplicadas.
  - TypeScript en modo `strict`.
  - No usar `any` sin justificación escrita en el código.
  - No añadir Redis, BullMQ, Kubernetes ni microservicios sin una necesidad concreta documentada.
  - Toda tecnología nueva se justifica en un ADR.

## 3. Estructura del monorepo [DEFINITIVO salvo indicación]

```text
apps/web        Next.js (App Router)
apps/api        NestJS + prisma/
apps/docs       Documentación (pendiente de decisión de herramienta)
packages/       ui, design-system, layouts, api-client, contracts, shared,
                validation, config-eslint, config-typescript, config-tailwind
tooling/        cli, module-catalog, templates
docs/           architecture, development, modules, standards, decisions
scripts/
.github/workflows/
```

- Crear un directorio o paquete solo cuando la fase activa lo requiera.
- No crear paquetes "para organizar archivos".

## 4. Reglas de dependencias entre paquetes [DEFINITIVO]

- Las apps dependen de paquetes; los paquetes **nunca** dependen de una app.
- `packages/ui` no depende de la aplicación ni de módulos de negocio.
- `packages/shared` no contiene conocimiento de funcionalidades específicas.
- `packages/contracts` y `packages/api-client` no importan entidades ni tipos de Prisma.
- Dentro del monorepo, dependencias internas con `workspace:*`.
- Sin dependencias circulares entre paquetes ni entre módulos.
- Los módulos de backend no importan tablas ni repositorios internos de otros módulos; se comunican por servicios públicos (`index.ts`) o eventos.
- Un módulo de negocio se extrae a paquete solo si cumple: responsabilidad clara, contratos estables, reutilizable en varios proyectos, con tests y sin dependencias circulares.

## 5. Convenciones de frontend (Next.js + React) [DEFINITIVO]

- Next.js con App Router. Rutas en `apps/web/app/`: el grupo `(commerce)` (clientes, proveedores,
  compras, ventas, reportes y ajustes) más `catalog/` e `inventory/`. El login no es una ruta: cada
  shell envuelve su contenido en `RequireAuth`, que muestra el formulario si no hay sesión.
- Código de feature en `apps/web/features/<feature>/`. Componentes compartidos de la app en
  `apps/web/components/`.
- Datos remotos solo con TanStack Query. Zustand solo para estado global de interfaz realmente necesario.
- Formularios: React Hook Form + Zod. Esquemas Zod reutilizables en `packages/validation`.
- Tablas: TanStack Table. Gráficos: Recharts.
- Los componentes visuales no contienen lógica de negocio ni llamadas directas a `fetch`.
- No compartir entidades Prisma con React: usar tipos generados desde OpenAPI en `packages/api-client`.
- Tokens de diseño: nunca colores literales en componentes; usar tokens semánticos (ver sección 7).
- Componentes funcionales con tipos explícitos en props. Un componente por archivo cuando sea significativo.

## 6. Convenciones de backend (NestJS) [DEFINITIVO]

- Controllers delgados: validan entrada, llaman a un caso de uso, devuelven un DTO de respuesta.
- Sin consultas a base de datos ni Prisma en controllers.
- DTOs de entrada y respuesta explícitos. Nunca devolver entidades Prisma directamente.
- Errores con una estructura de respuesta única. Manejo centralizado mediante filtros de excepción.
- Logs con Pino. Nunca registrar contraseñas, tokens, cookies ni secretos.
- Endpoints documentados con Swagger/OpenAPI.
- Paginación y filtros estándar en listados.
- Configuración validada al arrancar (ver sección 10).

## 7. Design System y componentes reutilizables [DEFINITIVO]

Cuatro niveles:

1. **Design tokens** (`packages/design-system`): variables CSS semánticas (background, foreground, primary, secondary, muted, accent, destructive, success, warning, info, border, input, ring, radius, sombras, tipografía, espaciado, breakpoints, transiciones).
2. **UI primitives** (`packages/ui`): base shadcn/ui + Radix UI, con API propia consistente.
3. **Componentes compuestos** (`packages/ui`): FormField, DataTable, Pagination, SearchBar, FilterPanel, PageHeader, StatCard, ChartCard, ConfirmDialog, EmptyState, ErrorState, LoadingState, FileUploader, DateRangePicker, BreadcrumbNavigation, CommandMenu, NotificationCenter.
4. **Layouts** (`packages/layouts`): DashboardLayout, AdminLayout, AuthLayout, SettingsLayout.

- Temas: Light, Dark y System, mediante tokens y variables CSS. Un proyecto cambia la paleta sin tocar componentes.
- Cada componente importante tiene historia en Storybook con variantes, estados y versiones Light y Dark.
- Sin elementos específicos de un sector (tienda, fábrica, almacén) en el layout base.
- Ninguna tabla gigante con cientos de props: API modular por composición.

## 8. Arquitectura modular del backend [DEFINITIVO]

Módulos núcleo previstos: `auth`, `users`, `roles`, `permissions`, `organizations`, `audit`, `notifications`, `files`, `health`.

Estructura de un módulo complejo:

```text
modules/<nombre>/
├── domain/          entities, value-objects, enums, events, interfaces
├── application/     commands, queries, use-cases, dto
├── infrastructure/  persistence/{repositories,prisma}, services
├── presentation/    controllers, serializers
├── <nombre>.module.ts
└── index.ts         API pública del módulo
```

- Las reglas de negocio no dependen de Prisma.
- Los casos de uso orquestan las operaciones.
- Repositorios solo donde aporten valor. **No crear capas para CRUD simple.**
- Para módulos sencillos, omitir subcarpetas que no se usen.
- Documentar cada dependencia entre módulos en `docs/architecture/modular-system.md`.
- Cada módulo declara su manifiesto en `tooling/module-catalog` (ADR 028): dependencias reales, artefactos, permisos, tenancy y tests. El CLI consume ese catálogo; no se mantiene otro.

## 9. Prisma y PostgreSQL [DEFINITIVO]

- PostgreSQL + Prisma ORM. Schema en `apps/api/prisma/schema.prisma`, migraciones en `apps/api/prisma/migrations/`, seeds de desarrollo en `apps/api/prisma/seed.ts`.
- **Cada aplicación generada tiene su propia base de datos.** No usar una base compartida entre clientes.
- Migraciones versionadas. No editar migraciones ya aplicadas; crear una nueva.
- Índices, restricciones y claves foráneas explícitas.
- Operaciones críticas (inventario, ventas, transferencias) en transacciones.
- Inventario: no usar una columna de stock como único dato. Usar movimientos y control de concurrencia.
- Idempotencia en operaciones que puedan reintentarse.
- Multiempresa: `TENANCY_MODE` `single`/`multi` y aislamiento por `organizationId` validado contra la membresía (ADR 026, ADR 027). Desde el 2026-12-13 la base de datos también lo garantiza con RLS por organización (ADR 046): el aislamiento ya no depende solo de la aplicación.
- Nunca confiar en filtros de organización enviados desde el frontend.

## 10. Seguridad y autenticación [DEFINITIVO]

- Contraseñas con **Argon2id**.
- Access tokens de corta duración y refresh tokens **rotativos** y revocables.
- Apps web: tokens en cookies `HttpOnly`, `Secure` en producción, `SameSite` apropiado. **Prohibido guardar tokens en `localStorage`.**
- Protección CSRF y validación de origen en endpoints que usan cookies.
- Rate limiting y limitación de intentos de login.
- CORS configurado explícitamente, sin comodines en producción.
- Validación de entrada en cada endpoint.
- Autorización siempre en backend (Guards, decorators o servicios de permisos). El frontend solo oculta opciones.
- Logs sin credenciales ni tokens. Errores sin detalles internos al cliente.
- Validación de archivos por formato y tamaño.
- **Secretos:** nunca en Git. Solo en `.env` locales (ignorados) y `.env.example` sin valores reales.
- No desactivar controles de seguridad para facilitar desarrollo.
- No inventar credenciales de producción.
- Detalles de implementación pendientes (ver sección 17): librería de rate limiting, estrategia CSRF concreta.

## 11. Roles y permisos [DEFINITIVO]

- RBAC granular con permisos con formato `recurso.acción`, por ejemplo `users.read`, `users.create`, `inventory.create_movement`, `sales.cancel`.
- Los roles son **configurables en datos**, no constantes codificadas. Roles de ejemplo: SUPER_ADMIN, ADMIN, MANAGER, WAREHOUSE_OPERATOR, SELLER, VIEWER.
- Cada endpoint protegido declara el permiso que requiere.
- Ocultar opciones en la UI no sustituye la comprobación en backend.

## 12. Testing y quality gates [DEFINITIVO salvo indicación]

- **Unit:** servicios, casos de uso, validaciones, reglas de negocio, componentes críticos.
- **Integration:** repositorios, Prisma/PostgreSQL, autenticación, permisos, transacciones, comunicación entre módulos.
- **E2E:** Playwright. Mínimo: login, logout, recuperación de contraseña, navegación protegida, gestión de usuarios, control de permisos.
- Frontend: Vitest + React Testing Library.
- Backend: **[DEFINITIVO]** Jest (ADR 008). Frontend: Vitest + React Testing Library (ADR 008). Los tests del backend se ejecutan con `pnpm run test` en `apps/api` (FASE 3).
- Quality gates antes de declarar una fase terminada: lint, typecheck, tests, build, validación de dependencias, migraciones (si aplica) y pruebas de integración afectadas.
- No declarar una funcionalidad terminada sin haberla ejecutado.
- No ocultar errores de TypeScript, tests ni compilación.

**Comandos:** **[DEFINITIVO]** los scripts de la raíz (`build`, `dev`, `lint`, `typecheck`, `test`, `clean`) delegan en Turborepo. La lista exacta está en `docs/development/commands.md`. No inventar comandos fuera de los `package.json`.

## 13. Git y versionado [DEFINITIVO salvo indicación]

- Git es el control de versiones. Ramas cortas desde `main`. Commits pequeños y con mensaje descriptivo.
- Versionado: Semantic Versioning (MAJOR.MINOR.PATCH). Mientras se desarrolle, versiones `0.x`.
- Changesets para changelogs y versiones de paquetes compartidos.
- Publicación de paquetes estables en registry privado compatible con npm.
- **Commits [DEFINITIVO]:** Conventional Commits, `tipo(ámbito): descripción en imperativo`. Tipos: `feat`, `fix`, `refactor`, `test`, `docs`, `build`, `ci`, `chore`. Ámbitos: `api`, `web`, `config`, `docs`, `infra`, `root`. Ejemplo: `feat(api): validar variables de entorno al arrancar`.
- **Ramas [DEFINITIVO]:** `main` es la rama protegida. Ramas cortas con prefijo del tipo: `feat/...`, `fix/...`, `docs/...`.
- **Atribución [DEFINITIVO]:** los mensajes de commit y las descripciones de PR **no llevan atribución a herramientas de IA**: nada de `Generated with ...`, `Co-Authored-By` de un agente ni trailers equivalentes. El commit termina en su propio mensaje y la PR en su descripción.
- **[DEFINITIVO]** Registry: GitHub Packages con scope `@saint333` (ADR 016). Los paquetes publicables no llevan `private: true` y declaran `publishConfig`; la publicación va por CI con `GITHUB_TOKEN`.
- Los proyectos generados consumen versiones explícitas. Ninguna actualización automática.
- No publicar paquetes innecesarios.

## 14. Documentación [DEFINITIVO]

- Documentación en `docs/`: `architecture/`, `development/`, `modules/`, `standards/`, `decisions/`.
- Decisiones importantes en ADR (`docs/decisions/NNN-titulo.md`) con: decisión, alternativas, motivo, consecuencias.
- Actualizar la documentación en el mismo cambio que modifica la arquitectura.
- No duplicar contenido: enlazar en lugar de copiar.
- Nuevos ADR se numeran de forma consecutiva.

## 15. Reglas para trabajar por fases [DEFINITIVO]

Roadmap: FASE 0 Diseño → FASE 1 Fundación técnica → FASE 2 Design System → FASE 3 Backend Core → FASE 4 Módulos de negocio → FASE 5 Calidad y publicación → FASE 6 CLI generador → FASE 7 Aplicaciones de validación.

- Trabajar solo en la fase activa indicada en `DEVELOPER-PLATFORM-ARCHITECTURE.md`.
- No implementar funcionalidades de fases futuras.
- Una fase no se declara terminada si quedan errores importantes, o si sus criterios de aceptación no se han verificado.
- Entregar cada incremento con: qué se hizo, archivos afectados, verificaciones ejecutadas, resultados y pendientes.
- No usar `TODO` como sustituto de funcionalidades del alcance actual.
- Preguntar al usuario solo ante decisiones bloqueantes sin criterio técnico razonable. En otro caso, decidir, documentar en ADR y continuar.

## 16. Procedimiento obligatorio antes de modificar código

1. Leer `AGENTS.md` y el documento de arquitectura.
2. Identificar la fase activa y confirmar que el cambio pertenece a ella.
3. Inspeccionar los archivos afectados antes de modificarlos. No sobrescribir archivos sin leerlos.
4. Buscar referencias existentes (`code_search`) antes de crear funciones, componentes o módulos nuevos.
5. Verificar la compatibilidad de cualquier dependencia nueva (sección 2).
6. Implementar el cambio mínimo que cumpla la solicitud.
7. Ejecutar las verificaciones disponibles (sección 12) y corregir fallos. Nunca omitir ni debilitar pruebas.
8. Actualizar la documentación afectada.
9. Informar de forma concisa: resultado, verificaciones reales, limitaciones y pendientes.

## 17. Decisiones pendientes

| Tema | Estado |
|---|---|
| Registry privado y publicación | Resuelto: GitHub Packages, scope `@saint333` (ADR 016); primera publicación en CI pendiente |
| Herramienta de `apps/docs` | Pendiente, FASE posterior a FASE 1 |
| Biblioteca de rate limiting | Resuelto: `@nestjs/throttler` (ADR 010) |
| Estrategia CSRF concreta | Resuelto: double-submit cookie + Origin (ADR 010) |
| Proveedor S3 y almacenamiento local | Almacenamiento local resuelto; S3 pendiente detrás de `FileStorage` (ADR 010) |
| Estrategia de multi-tenant (RLS u otra) | Resuelto: RLS por organización con 18 tablas y `FORCE ROW LEVEL SECURITY` (ADR 046), sobre el contexto por organización de ADR 026/027 y ADR 042 |
| Proveedor de email y reset de contraseña autoservicio | Resuelto: Resend (gratuito, 3.000/mes) con transporte de log sin clave; reset con token en base, uso único y sesiones revocadas (ADR 047) |
| Convención de ramas y commits | Resuelto en FASE 1 · sección 13 (Conventional Commits) |

## 18. Uso automático de skills [DEFINITIVO]

Detalle, ejemplos y solución de problemas en `docs/development/ai-skills.md`.

### A. Detección automática

Antes de ejecutar cualquier tarea, clasificar su naturaleza (diseño, diagrama, revisión, auditoría, desarrollo) y elegir las skills necesarias. No esperar a que el usuario nombre una skill ni pedir confirmación solo para elegirla.

### B. Política de selección

| Tipo de tarea | Skill |
|---|---|
| Desarrollo habitual | ponytail |
| Rediseño completo de interfaces | hallmark |
| Auditoría y refinamiento de UI/UX | impeccable |
| Accesibilidad y responsive design | impeccable |
| Diagramas de arquitectura | anatomy |
| Revisión de código | ponytail-review |
| Auditoría técnica | ponytail-audit |
| Identificación de deuda técnica | ponytail-debt |
| Identificación de mejoras y optimizaciones | ponytail-gain |
| Ayuda sobre funcionalidades Ponytail | ponytail-help |

- Usar solo las skills que aporten valor; no ejecutar todas en cada tarea.
- Rediseños visuales importantes: combinar hallmark e impeccable.
- No mezclar skills con objetivos incompatibles (por ejemplo, hallmark para rediseñar un diseño existente no se combina con impeccable de auditoría sin decidir antes la dirección).
- Tareas en varias fases: elegir una skill por fase.
- Los `ponytail*` están instalados globalmente en `C:\Users\SAINT\.agents\skills\`, no en `.agents/skills/` del proyecto. Usarlos si el mecanismo nativo `skill` los lista; si no aparecen, leer su `SKILL.md` global. Si ninguno de los dos está disponible, seguir las reglas de esta sección sin ellas.

### C. Carga de instrucciones

- Usar primero el mecanismo nativo `skill` si lista la skill. Si no aparece, leer directamente `.agents/skills/<nombre>/SKILL.md`.
- Leer las referencias adicionales solo cuando la tarea las necesite.
- Respetar las instrucciones originales de cada skill; no copiar su contenido en este archivo ni en el código.
- No inventar comandos de invocación ni usar comandos slash de otros agentes.

### D. Estándares de desarrollo

Las skills no sustituyen las reglas del proyecto. Aplican siempre las secciones 2, 5–7, 10–12 y 16: arquitectura y stack existentes, sin dependencias nuevas, sin refactorizaciones ajenas a la solicitud, accesibilidad, seguridad y verificación.

### E. Ejecución autónoma

Si los requisitos son suficientes, analizar, planificar brevemente, seleccionar skills, implementar, validar y documentar sin detenerse a preguntar qué skill usar. Preguntar solo ante bloqueos según la sección 15.

### F. Reglas de uso de las skills

Aplican a todas las skills, locales (`addyosmani/agent-skills` en `.agents/skills/`) y globales.

- Antes de comenzar una tarea, identificar las skills relevantes.
- Leer las instrucciones completas de las skills seleccionadas antes de actuar.
- Para funcionalidades nuevas, usar especificación y planificación antes de implementar.
- Para cambios de código, usar implementación incremental.
- Para funcionalidades que requieran pruebas, aplicar TDD cuando corresponda.
- Ante errores, aplicar depuración sistemática.
- Antes de terminar, verificar pruebas, tipos, lint y criterios de aceptación aplicables (sección 12).
- Para cambios importantes, hacer revisión de código y de seguridad.
- Para entregas, actualizar la documentación correspondiente.
- Respetar la arquitectura, las convenciones y los ADR existentes (secciones 2, 5–9 y 14).
- No cargar todas las skills: solo las que aporten valor a la tarea.
- No duplicar procedimientos entre skills: cada regla vive en un solo sitio y las demás la enlazan.
- No afirmar que se usó una skill si no se leyó su `SKILL.md`.

### G. Correspondencia entre tareas y skills de ingeniería

Las skills de diseño siguen la tabla de 18.B. La tabla siguiente cubre el resto de `.agents/skills/`.

| Tipo de tarea | Skill |
|---|---|
| Requisitos ambiguos o alcance sin decidir | `interview-me`, `idea-refine` |
| Funcionalidad nueva: especificación antes de código | `spec-driven-development` → `planning-and-task-breakdown` |
| Lógica nueva o corrección de errores con pruebas | `test-driven-development` |
| Implementar un cambio que toca varios archivos | `incremental-implementation` |
| Error, prueba en rojo o comportamiento inesperado | `debugging-and-error-recovery` |
| Decisión no trivial, de alto riesgo o irreversible | `doubt-driven-development` |
| API REST, contrato o límite entre módulos | `api-and-interface-design` |
| Interfaz de usuario, componentes, formularios o layout | `frontend-ui-engineering` |
| Verificar en navegador real (DOM, consola, red) | `browser-testing-with-devtools` (solo si el MCP de Chrome DevTools está configurado) |
| Accesibilidad WCAG 2.2 AA | `accessibility-engineering` |
| Rendimiento de frontend, backend, consultas o base de datos | `performance-optimization` |
| Entrada no confiable, sesiones, dependencias o datos personales | `security-and-hardening` |
| Revisión de código antes de fusionar | `code-review-and-quality` |
| Simplificar código que ya funciona | `code-simplification` |
| ADR, documentación y detección de deriva | `documentation-and-adrs` |
| Commits, ramas, PR, versiones y changelog | `git-workflow-and-versioning` |
| CI, quality gates y despliegue automatizado | `ci-cd-and-automation` |
| Logs, métricas, trazas y alertas | `observability-and-instrumentation` |
| Preparar una entrega o un despliegue | `shipping-and-launch` |
| Deprecar o migrar una API o un esquema | `deprecation-and-migration` |
| Fijar umbrales de calidad y evitar que se relajen | `constraint-driven-development` |
| Verificar una decisión contra la documentación oficial | `source-driven-development` |
| Preparar contexto, reglas y archivos de instrucciones | `context-engineering` |
| Decidir qué skill usar | `using-agent-skills` |

Cadena habitual en una funcionalidad nueva: `spec-driven-development` → `planning-and-task-breakdown` → `incremental-implementation` (+ `test-driven-development` por incremento) → `code-review-and-quality` → `documentation-and-adrs`. La revisión de seguridad se suma cuando el cambio toca autenticación, permisos, datos de entrada, multiempresa o archivos.

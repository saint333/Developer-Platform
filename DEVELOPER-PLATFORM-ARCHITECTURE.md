# Developer Platform: arquitectura

Documento de referencia de la FASE 0. Las reglas operativas para agentes están en [AGENTS.md](AGENTS.md). Las decisiones con su justificación están en [docs/decisions/](docs/decisions/).

## 1. Principios

1. Reutilización real, no abstracciones prematuras.
2. Monolito modular en backend.
3. Independencia de cada proyecto generado.
4. Frontend sin lógica de negocio duplicada.
5. Seguridad desde el diseño.

## 2. Diagrama de contexto

```text
┌──────────────────────────────────────────────────────────────┐
│                     Developer Platform                       │
│                                                              │
│  packages/*  (UI, tokens, layouts, contratos, cliente API)   │
│  apps/web    apps/api    tooling/cli (FASE 6)                │
└──────────────┬───────────────────────────────────────────────┘
               │  copia / generación (no dependencia en runtime)
               ▼
┌──────────────────────────────┐   ┌──────────────────────────────┐
│ Proyecto cliente A           │   │ Proyecto cliente B           │
│ repo · BD · .env · deploy    │   │ repo · BD · .env · deploy    │
└──────────────────────────────┘   └──────────────────────────────┘
```

## 3. Arquitectura de runtime

```text
Next.js (apps/web)
   │  api-client (tipos desde OpenAPI)
   ▼
NestJS (apps/api)  ── REST + Swagger ──
   │  Controllers (delgados)
   ▼
Application (casos de uso)
   ▼
Domain (reglas de negocio, sin Prisma)
   ▼
Infrastructure (Prisma, repositorios, servicios)
   ▼
PostgreSQL
```

Autenticación: cookies `HttpOnly` con access token corto y refresh token rotativo (ver [ADR 007](docs/decisions/007-authentication.md)).

## 4. Estructura del monorepo

La estructura objetivo es la de `plan_maestro.md` §4, sin cambios por ahora. Se crean directorios solo cuando la fase lo requiera.

| Directorio | Responsabilidad | Cuándo |
|---|---|---|
| `apps/web` | Frontend Next.js | FASE 1 |
| `apps/api` | Backend NestJS y Prisma | FASE 1 |
| `apps/docs` | Documentación navegable | Pendiente |
| `packages/config-typescript` | `tsconfig` base estricto | FASE 1 |
| `packages/config-eslint` | ESLint compartido | FASE 1 |
| `packages/config-tailwind` | Preset Tailwind | FASE 2 |
| `packages/design-system` | Tokens y temas | FASE 2 |
| `packages/ui` | Primitives y componentes compuestos | FASE 2 |
| `packages/layouts` | Layouts de aplicación | FASE 2 |
| `packages/validation` | Esquemas Zod compartidos | Cuando existan esquemas reutilizados por formularios (ADR 011) |
| `packages/contracts` | Tipos y contratos API | Pendiente: el cliente generado cubre el contrato actual |
| `packages/api-client` | Cliente generado desde OpenAPI | Implementado en FASE 5 |
| `packages/shared` | Utilidades realmente compartidas | Cuando exista un uso real |
| `tooling/cli`, `tooling/templates` | Generador de aplicaciones y plantilla full-stack | FASE 6 (ADR 017) y generador por composición (ADR 029); `tooling/generators` no se ha creado por falta de uso |
| `tooling/module-catalog` | Contrato, manifiestos y resolución de módulos (privado) | Fase de contratos (ADR 028) |

Nota: `config-eslint`, `config-typescript` y `config-tailwind` se dividen por responsabilidad, tal como indica el plan maestro.

## 5. Reglas de dependencias

```text
apps/*  ──►  packages/*
packages/ui  ──►  design-system (tokens)
packages/layouts  ──►  ui
packages/api-client  ──►  contracts
apps/api  ──►  contracts  (nunca al revés)
```

- Prohibido: `packages/*` → `apps/*`.
- Prohibido: `packages/*` importando Prisma.
- Prohibido: dependencias circulares.
- Dependencias internas con `workspace:*`.

## 6. Monolito modular (backend)

Módulos núcleo: `auth`, `users`, `roles`, `permissions`, `organizations`, `audit`, `notifications`, `files`, `health`.

Dependencias permitidas entre módulos núcleo:

```text
auth ──► users
roles ──► permissions
users ──► roles
audit ◄── (cualquier módulo, por evento)
notifications ◄── (cualquier módulo, por evento)
files ──► (sin dependencias de negocio)
health ──► (sin dependencias de negocio)
```

Cada módulo expone solo su `index.ts`. El acceso a tablas de otro módulo está prohibido.

## 7. Alcance por fase

| Fase | Objetivo | Estado |
|---|---|---|
| 0 | Diseño, ADR, roadmap | Completada |
| 1 | Fundación técnica: monorepo, Next.js, NestJS, PostgreSQL, Prisma, Docker Compose, ESLint, Prettier, CI | **Completada** (ver [setup.md](docs/development/setup.md)) |
| 2 | Design System: tokens, temas, primitives, compuestos, layouts, DataTable, gráficos, Storybook | **Completada** (ADR 009) |
| 3 | Backend Core: auth, usuarios, roles, permisos, auditoría, notificaciones, archivos, Swagger, health | **Completada** (ADR 010 y ADR 011) |
| 4 | Módulos de negocio: productos, categorías, variantes, clientes, proveedores, almacenes, inventario, compras, ventas, reportes | **Completada (ADR 019)**: catálogo, almacenes, inventario, variantes, clientes, proveedores, compras, ventas y reportes entregados (ADR 015, ADR 020, ADR 021, ADR 022, ADR 023, ADR 024 y ADR 025) |
| 5 | Calidad y publicación: E2E, OpenAPI, cliente API, Changesets, publicación privada, CI/CD | **Completada**: OpenAPI, cliente, Changesets, CI, E2E y publicación (ADR 013 y ADR 016) |
| 6 | CLI generador y ciclo de vida de las aplicaciones generadas | **Completada**: generador por composición (ADR 017 y ADR 029) y ciclo de vida con `doctor`, `outdated`, `diff` y `upgrade` (ADR 033–037); cierre formal en `docs/audits/2026-12-cierre-formal-fase-6.md` |
| 7 | Dos aplicaciones de validación (tienda de ropa y almacén de fábrica) | **Completada**: ambas generadas con el CLI, instaladas desde GitHub Packages, con typecheck y build correctos (ADR 018). No hay fase siguiente definida: cualquier incremento nuevo necesita nombre y alcance propios, y reabrir esta fase exige un ADR |

### Criterios de aceptación de FASE 1

- Build, typecheck y lint pasan desde la raíz (verificado).
- PostgreSQL en Docker y conexión de Prisma verificadas con `db:check` (verificado).
- Instalación documentada en `docs/development/setup.md`.
- Frontend y backend arrancan en modo `dev`: **no verificado en esta sesión**.
- CI definida en `.github/workflows/ci.yml`: **no ejecutada en GitHub**.

### Criterios de aceptación de FASE 2

- Tokens semánticos y temas Light/Dark/System en `packages/design-system`, mapeados a utilidades Tailwind por `packages/config-tailwind` (verificado en build de `apps/web` y Storybook).
- Primitivas, compuestos y layouts documentados con Storybook (`pnpm run build:storybook` verificado).
- Tests de `packages/ui` en Vitest + React Testing Library: 47 pruebas en verde (14 archivos).
- `pnpm run lint`, `pnpm run typecheck`, `pnpm run test` y `pnpm run build` pasan desde la raíz.
- `apps/web` consume los estilos y el `ThemeProvider` del paquete `ui`.

### Criterios de aceptación de FASE 3

- Autenticación con cookies `HttpOnly`, access token corto y refresh rotativo revocable.
- Sesiones listables y revocables por el propio usuario, y cambio de contraseña autenticado.
- CRUD de usuarios, roles y permisos; autorización comprobada en backend con `PermissionsGuard`.
- Auditoría de acciones sensibles y notificaciones internas.
- Archivos con validación MIME/tamaño, metadatos, descarga y borrado con control de acceso.
- Swagger en `/docs`, health checks, validación de entorno y errores con estructura única.
- Tests de API: 9 suites y 38 pruebas en Jest; autorización, CSRF, sesiones y archivos cubiertos.
- `pnpm run lint`, `pnpm run typecheck`, `pnpm run test` y `pnpm run build` pasan desde la raíz.
- Documentación de módulos y estándares en `docs/modules/core.md` y `docs/standards/conventions.md`.

### Estado de FASE 4 (completada tras reapertura)

Alcance inicial cerrado en [ADR 015](docs/decisions/015-phase-4-scope.md): Productos, Categorías,
Almacenes e Inventario. La reapertura de [ADR 019](docs/decisions/019-phase-4-reopened-modules.md)
añadió variantes, clientes, proveedores, compras, ventas y reportes, todos entregados.

- Modelos `Category` y `Product` con migración aplicada; sin columna de stock (ADR 012).
- Modelos `Warehouse` e `InventoryMovement` con migración aplicada; el saldo se deriva de los
  movimientos y no existe columna de stock (ADR 014).
- Endpoints `/categories`, `/products`, `/warehouses` e `/inventory/*` con paginación, filtros,
  estado y RBAC (`categories.*`, `products.*`, `warehouses.*`, `inventory.*`).
- Inventario con movimientos `IN`/`OUT`/`ADJUSTMENT`, rechazo de saldo negativo en transacción
  Serializable, movimientos inmutables e `idempotencyKey` única.
- Validación Zod y auditoría en todos los módulos.
- Pruebas: 12 suites y 57 pruebas unitarias de API en verde, más 2 de integración contra
  PostgreSQL en una base aislada (`TEST_DATABASE_URL`). Sin la variable, la suite de integración
  se omite.
- Frontend `/catalog/*` y `/inventory/*` con TanStack Query, React Hook Form y Zod.
- Verificado: `pnpm run lint`, `pnpm run typecheck`, `pnpm run test`, `pnpm run build` y
  `pnpm run openapi:check` desde la raíz, y el flujo autenticado con Playwright.

#### Reapertura de FASE 4 (ADR 019)

Los módulos aplazados se implementan de uno en uno (ADR 019). Estado de los incrementos:

- **Variantes (entregado, ADR 020):** modelo `ProductVariant` ligado a `Product` con borrado en
  cascada, `sku` único global, `name`, `price Decimal(12,2)?` que hereda el del producto cuando es
  nulo, `isActive` y timestamps. Endpoints `/variants` con paginación, filtros `productId` e
  `isActive`, consulta, alta, edición y estado; permisos `variants.read/create/update`.
  Migración `20261202232226_add_product_variants`. Sin stock por variante: el inventario sigue por
  producto (ADR 014). 8 pruebas unitarias y 2 de integración. Frontend en
  `apps/web/features/catalog/variant-{form,manager}.tsx` con ruta `/catalog/variants` y 3 pruebas
  Vitest.
- **Clientes (entregado, ADR 021):** modelo `Customer` con `code` único, documento fiscal
  indexado sin unicidad, `email`, `phone`, `address` y estado. Endpoints `/customers` con
  búsqueda por nombre, código o documento y filtro de estado; permisos
  `customers.read/create/update`. Migración `20261202233346_add_customers`. 7 pruebas unitarias y
  2 de integración. Frontend en `/customers` con alta/edición, búsqueda, estado y paginación
  (`apps/web/features/customers`).
- **Proveedores (entregado, ADR 022):** modelo `Supplier` con `code` único, contacto,
  documento fiscal indexado sin unicidad, email, teléfono, dirección y estado. Endpoints
  `/suppliers` con la misma forma que `/customers`; permisos `suppliers.read/create/update`.
  Migración `20261202234021_add_suppliers`. 7 pruebas unitarias y 2 de integración.
- **Compras (entregado, ADR 023):** modelo `Purchase`/`PurchaseLine` con estados `DRAFT`,
  `RECEIVED` y `CANCELLED`, total derivado y recepción atómica e idempotente que genera entradas
  de inventario (`createMovementBatch`). Endpoints `/purchases`; permisos
  `purchases.read/create/update/receive`. Migración `20261202234619_add_purchases`. 9 pruebas
  unitarias y 2 de integración.
- **Ventas (entregado, ADR 024):** modelo `Sale`/`SaleLine` con cliente opcional, estados
  `DRAFT`, `CONFIRMED` y `CANCELLED`, total derivado y confirmación atómica e idempotente que
  descuenta stock rechazando saldo negativo. Endpoints `/sales`; permisos
  `sales.read/create/update/confirm`. Migración `20261202235336_add_sales`. 11 pruebas unitarias
  y 2 de integración.
- **Reportes (entregado, ADR 025):** un endpoint de solo lectura `GET /reports/overview?from=&to=`
  que compone ventas confirmadas, compras recibidas y saldo de inventario mediante los servicios
  públicos de cada módulo; permiso `reports.read`. Sin migración. 3 pruebas unitarias y 1 de
  integración.

#### Detalle del catálogo

- Modelos `Category` y `Product` con migración aplicada; sin columna de stock (ADR 012).
- Endpoints `/categories` y `/products` con paginación, filtros, estado y RBAC (`categories.*`,
  `products.*`).
- Validación Zod, auditoría y pruebas de servicio: 2 suites nuevas, 13 pruebas; total de API
  11 suites y 51 pruebas.
- Frontend `/catalog/categories` y `/catalog/products` con TanStack Query, React Hook Form y
  Zod; login y refresh con token solo en memoria.
- Verificado: lint, typecheck, tests y build de `apps/api`; lint, typecheck y build de
  `apps/web`. El flujo autenticado en navegador no se ejecutó por falta de credenciales de
  semilla.
- Documentación en `docs/modules/catalog.md` y ADR 012.

### Estado de FASE 5 (cierre, ADR 030–032)

- Paquetes publicados importables como ESM: normalización de `dist`, `check:esm` y verificación
  de `.tgz`; patch pendiente de publicar (`ui@0.1.2`, `layouts@0.1.2`).
- Composiciones sin `core` ya se generan: grupo `identity` en el catálogo y `verifyManifests`
  antes de componer. Matriz Tier 1 de seis composiciones y seis entradas inválidas.
- CI: `check:esm`, negativo de composición inválida y job `generated-app` (Tier 2) con `core,products`
  y `core,inventory`; `compositions.yml` semanal (Tier 3).
- Guías de CLI, aplicaciones generadas, composiciones y errores; comandos y estado actualizados.

### Estado de FASE 5 (verificada)

- Auditoría del Design System: catálogo completo (tokens, primitivas, compuestos, layouts y
  Storybook). Se cerró el único hueco de pruebas con `CommandMenu` (3 pruebas nuevas).
- Contrato OpenAPI exportado de forma reutilizable desde `apps/api/src/openapi/` a
  `packages/api-client/openapi.json`; Swagger y la exportación comparten documento.
- `packages/api-client` con cliente tipado (`openapi-typescript` + `openapi-fetch`), pruebas y
  comprobación de sincronización en CI. No importa Prisma.
- Parámetros de paginación y filtros documentados con `@ApiQuery` en los listados.
- Changesets configurado con SemVer; primer changeset para el cliente API.
- E2E con Playwright en `e2e/auth.spec.ts`: navegación protegida sin sesión, inicio de sesión,
  persistencia tras recarga y cierre de sesión, más rechazo de credenciales inválidas. 2 pruebas
  en verde contra la API y PostgreSQL reales. Requiere `E2E_ADMIN_PASSWORD` (o
  `SEED_ADMIN_PASSWORD`); sin ella se omiten.
- CI añade build de Storybook, `openapi:check` y un trabajo `e2e` con PostgreSQL 17, migraciones
  (`db:deploy`), seed y arranque de la API.
- Publicación en GitHub Packages con scope `@saint333` (ADR 016): `publishConfig` en los siete
  paquetes publicables y trabajo `publish` con `changesets/action` y `GITHUB_TOKEN`. Primera
  publicación real ejecutada (`api-client@0.2.0`, `ui@0.1.0`, `layouts@0.1.0`).
- Build publicable: `ui`, `layouts` y `api-client` compilan a `dist` con declaraciones y exportan
  ese artefacto; `apps/web` construye contra él. En desarrollo, `tsc --watch` en los paquetes y
  Storybook con alias a las fuentes para conservar el hot reload (ADR 013, addendum).
- Consumo validado en un proyecto externo (Vite + React + TS estricto): instalación, typecheck
  contra las declaraciones publicadas y build con tokens y utilidades de `ui` y `layouts`.
- Estilos para consumidores: `@saint333/layouts/styles.css` incluye los de `ui`; `@source` en cada
  entrada evita depender del escaneo automático de Tailwind sobre `node_modules`.

### Criterios de aceptación de FASE 6 (verificados)

Criterios del plan maestro y su verificación en [ADR 017](docs/decisions/017-project-generator.md):

- **Comando de creación:** `create-saintstack-app <nombre>` en `tooling/cli` (paquete npm homónimo, ADR 043).
- **Selección de plantilla:** `--template=<nombre>` resuelve `tooling/templates/<nombre>` y rechaza
  nombres inválidos o plantillas inexistentes. Hoy solo existe `app`.
- **Selección de módulos:** `--modules=core,users,...` con catálogo en `tooling/cli/src/modules.ts`
  y por defecto `core`.
- **Validación de dependencias:** se rechazan módulos desconocidos y se listan las dependencias
  directas y transitivas que faltan antes de escribir archivos.
- **Generación de archivos:** copia de la plantilla con sustitución de nombre, versiones publicadas
  y módulos.
- **Configuración inicial:** `platform.config.json` con `{ name, template, modules }`; la selección
  se registra como configuración porque los módulos todavía no son paquetes reutilizables.
- **Instalación:** `pnpm install` con versiones fijas de `@saint333/*` desde GitHub Packages;
  verificada con una aplicación generada (typecheck y build en verde).
- **Inicialización Git:** repositorio con commit inicial; `--no-git` lo desactiva. La plantilla
  incluye `.gitignore` para no versionar `node_modules/` ni `dist/`.
- **Documentación:** este ADR, `README.md`, `docs/development/commands.md` y `AGENTS.md`.
- **Dos aplicaciones diferentes:** `tienda` (catálogo, variantes, clientes, proveedores, inventario,
  compras, ventas, reportes) y `almacen` (unidades, almacenes, movimientos, transferencias,
  inventario, compras) generadas con conjuntos de módulos distintos; la primera se instaló,
  compiló y pasó typecheck.

### Contratos de módulos (ADR 028)

Los módulos se describen en manifiestos tipados dentro de `tooling/module-catalog`. El CLI consume
essa fuente única para listar, validar, resolver dependencias y validar `platform.config.json`; cada
manifiesto declara modos `single`/`multi`, y la composición verifica el modo elegido. No mantiene
un catálogo propio. El detalle está en
[docs/architecture/module-contracts.md](docs/architecture/module-contracts.md).

### Generador de aplicaciones (ADR 029)

`create-saintstack-app <nombre> --modules=...` compone un proyecto independiente a partir del catálogo:

- **Backend y web:** copia los archivos declarados por cada módulo y registra sus módulos NestJS en
  `AppModule` en el orden resuelto.
- **Prisma:** compone `schema.prisma` desde el esquema real (quita relaciones inversas de modelos
  ausentes y rechaza claves foráneas incompletas) y filtra las migraciones históricas por sentencia,
  conservando solo las tablas, tipos e índices de la composición.
- **Seed y permisos:** incluye únicamente los permisos de los módulos seleccionados.
- **Frontend:** genera navegación, shell y página de inicio a partir de las rutas declaradas.
- **Configuración:** `.env.example`, `docker-compose.yml`, `README.md`, `platform.config.json` y
  `package.json` con versiones publicadas fijas, sin `workspace:`.
- **Seguridad de la generación:** colisiones detectadas, rutas normalizadas, destino no vacío
  rechazado y escritura atómica; `--preview` y `--plan` no escriben.

Verificado con dos composiciones reales (144 y 250 archivos) instaladas, migradas en PostgreSQL 17,
con seed, typecheck, tests y build en verde. Informe: `docs/audits/phase-4-application-generator.md`.

### Ciclo de vida de las aplicaciones generadas (ADR 033–037)

Una aplicación generada nace con los metadatos que permiten actualizarla sin sobrescribir trabajo:
`platform.lock.json` (versiones, migraciones, hash y ownership de cada archivo),
`.platform/baseline/` (contenido de la plataforma de la última sincronización, deduplicado por hash)
y `.platform/history.log`.

| Comando | Función | Decisión |
|---|---|---|
| `saint333 doctor` | Integridad de metadatos, archivos tocados y migraciones no declaradas | ADR 033 |
| `saint333 outdated` | Paquetes del lock frente a GitHub Packages, con riesgo patch/minor/major | ADR 036 |
| `saint333 diff` | Plan de tres vías contra `platform-v<X.Y.Z>`; no escribe | ADR 034 |
| `saint333 upgrade` | Aplica altas, bajas y actualizaciones sin conflicto; conflictos con `*.platform-new` y código `3` | ADR 034 y ADR 035 |

Reglas que sostienen la seguridad del ciclo:

- **Ownership:** `managed` sigue a la plataforma, `mergeable` se fusiona con `git merge-file` y
  `user-owned` (hoy `README.md`) nunca se sobrescribe ni se borra (ADR 034).
- **Migraciones inmutables:** el generador divide cada migración por módulo propietario y
  `collectPlan` conserva cualquier migración presente de la aplicación (`keep-local`); añadir un
  módulo añade migraciones, no reescribe las aplicadas (ADR 037).
- **Destructivas:** `DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, `DELETE FROM` y los cambios de tipo se
  rechazan antes de escribir (código `6`) sin `--backup` válido o `--allow-destructive` (ADR 035).
- **Recuperación:** copia de archivos en `.platform/backup/<marca>/` y journal con restauración del
  árbol; la base se recupera con `pg_restore` desde una copia que aporta el desarrollador (ADR 035).
- **Base de datos:** `--migrate` aplica con `prisma migrate deploy`, verifica la deriva, regenera el
  cliente Prisma y sincroniza permisos solo con upserts (ADR 037).

La garantía de restauración cubre los archivos del proyecto; el lock, la línea base y el historial se
escriben después del bloque restaurado (riesgo conocido documentado en
`docs/development/generated-apps.md`).

## 8. Diagramas adicionales

Los diagramas de módulos de negocio (inventario, compras, ventas) se crearán en la FASE 4, cuando existan los módulos.

## 9. Decisiones

| ADR | Tema | Estado |
|---|---|---|
| [001](docs/decisions/001-monorepo.md) | Monorepo con pnpm y Turborepo | Aceptado |
| [002](docs/decisions/002-modular-monolith.md) | Monolito modular | Aceptado |
| [003](docs/decisions/003-database.md) | PostgreSQL y Prisma, una BD por aplicación | Aceptado |
| [004](docs/decisions/004-api-contracts.md) | REST, OpenAPI y cliente generado | Aceptado |
| [005](docs/decisions/005-versioning.md) | Changesets y SemVer | Aceptado |
| [006](docs/decisions/006-multitenancy.md) | Multiempresa diferida | Aceptado |
| [007](docs/decisions/007-authentication.md) | Autenticación con cookies y refresh rotativo | Aceptado |
| [008](docs/decisions/008-backend-test-runner.md) | Jest en backend, Vitest en frontend | Aceptado |
| [009](docs/decisions/009-design-system.md) | Design System: tokens, paquetes y Storybook único | Aceptado |
| [010](docs/decisions/010-backend-core.md) | Alcance y decisiones de FASE 3 (Backend Core) | Aceptado |
| [011](docs/decisions/011-phase-3-closure.md) | Cierre de FASE 3 y alcance diferido | Aceptado |
| [012](docs/decisions/012-phase-4-catalog.md) | Primera porción de FASE 4: catálogo | Aceptado |
| [013](docs/decisions/013-phase-5-quality.md) | FASE 5: auditoría del Design System, OpenAPI, cliente y Changesets | Aceptada parcialmente |
| [014](docs/decisions/014-phase-4-inventory.md) | Inventario por movimientos, saldo derivado e idempotencia | Aceptado |
| [015](docs/decisions/015-phase-4-scope.md) | Cierre de FASE 4: alcance reducido y módulos aplazados | Aceptado |
| [016](docs/decisions/016-github-packages.md) | GitHub Packages como registry privado | Aceptado |
| [017](docs/decisions/017-project-generator.md) | Generador de proyectos, plantillas y módulos seleccionables | Aceptado |
| [018](docs/decisions/018-phase-7-validation.md) | FASE 7: validación con dos aplicaciones reales (tienda y almacén) | Aceptado |
| [019](docs/decisions/019-phase-4-reopened-modules.md) | Reapertura de los módulos aplazados de FASE 4 y orden de implementación | Aceptada |
| [020](docs/decisions/020-product-variants.md) | Módulo de variantes de producto | Aceptada |
| [021](docs/decisions/021-customers.md) | Módulo de clientes | Aceptada |
| [022](docs/decisions/022-suppliers.md) | Módulo de proveedores | Aceptada |
| [023](docs/decisions/023-purchases.md) | Módulo de compras | Aceptada |
| [024](docs/decisions/024-sales.md) | Módulo de ventas | Aceptada |
| [025](docs/decisions/025-reports.md) | Módulo de reportes | Aceptada |
| [026](docs/decisions/026-multiempresa.md) | Multiempresa con aislamiento por organización | Aceptado |
| [027](docs/decisions/027-arranque-contexto-organizacion.md) | Arranque del contexto de organización | Aceptado |
| [028](docs/decisions/028-contrato-manifiestos-modulos.md) | Contrato y manifiestos de módulos | Aceptado |
| [029](docs/decisions/029-generador-aplicaciones.md) | Generador de aplicaciones por composición de módulos | Aceptado |
| [030](docs/decisions/030-esm-paquetes-publicados.md) | ESM normalizado en los paquetes publicados | Aceptado |
| [031](docs/decisions/031-cierre-identidad-composiciones.md) | Grupo de identidad y cierre de modelos | Aceptado |
| [032](docs/decisions/032-distribucion-cli.md) | Distribución del CLI desde el repositorio | Aceptado |
| [033](docs/decisions/033-metadatos-ciclo-vida.md) | Metadatos y ciclo de vida de las aplicaciones generadas | Aceptado |
| [034](docs/decisions/034-ownership-y-merge.md) | Ownership de archivos y merge de tres vías | Aceptado |
| [035](docs/decisions/035-migraciones-y-recuperacion.md) | Migraciones incrementales y recuperación | Aceptado |
| [036](docs/decisions/036-versionado-compatibilidad.md) | Versionado y compatibilidad de plataforma y módulos | Aceptado |
| [037](docs/decisions/037-migraciones-estaticas-y-actualizacion-segura.md) | Migraciones estáticas y actualización segura | Aceptado |
| [038](docs/decisions/038-distribucion-publica-cli.md) | Distribución pública del CLI como paquete npm | Aceptado |
| [039](docs/decisions/039-administracion-organizaciones-permisos-efectivos.md) | Administración de organizaciones y permisos efectivos en el frontend | Aceptado |
| [040](docs/decisions/040-restauracion-verificable-de-backups.md) | Restauración verificable de backups antes de una migración destructiva | Aceptado |
| [041](docs/decisions/041-observabilidad-metricas-red.md) | Métricas RED en proceso, sin dependencias nuevas | Aceptado |
| [042](docs/decisions/042-defensa-multi-tenant.md) | Defensa multi-tenant: contexto obligatorio en la aplicación | Aceptado |
| [043](docs/decisions/043-nombre-publico-cli.md) | Nombre público del CLI: `create-saintstack-app` | Aceptado |
| [044](docs/decisions/044-carrera-refresh-tokens.md) | La carrera concurrente de refresh tokens no revoca la familia | Aceptado |
| [045](docs/decisions/045-distribucion-paquetes-runtime.md) | Distribución de los paquetes de runtime de las aplicaciones generadas | Aceptado |
| [046](docs/decisions/046-rls-multiempresa.md) | RLS multiempresa obligatorio (AUD-013) | Aceptado |
| [047](docs/decisions/047-recuperacion-contrasena-correo.md) | Recuperación de contraseña por correo (Resend) | Aceptado |

## 10. Pendientes (no decididos)

| Tema | Cuándo se decide |
|---|---|
| Jest o Vitest para el backend | Resuelto: Jest (ADR 008) |
| Herramienta de `apps/docs` | Pendiente |
| Registry privado concreto | Resuelto: GitHub Packages, scope `@saint333` (ADR 016) |
| Biblioteca de rate limiting | Resuelto: `@nestjs/throttler` (ADR 010) |
| Estrategia CSRF concreta | Resuelto: double-submit cookie + Origin (ADR 010) |
| Proveedor S3 y almacenamiento local | Almacenamiento local resuelto; S3 pendiente (ADR 010) |
| Proveedor de email y reset de contraseña | Resuelto: Resend con degradación a log; token en base de uso único (ADR 047) |
| Esquemas Zod compartidos (`packages/validation`) | Cuando existan consumidores reales (ADR 011) |
| Versiones exactas de Next.js, React, NestJS, Prisma, TypeScript | Resuelto en FASE 1 (ver `package.json`) |
| Aislamiento multi-tenant en la base de datos | Resuelto: RLS por organización en 18 tablas con `FORCE` (ADR 046) |

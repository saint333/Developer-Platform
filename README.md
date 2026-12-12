# Developer Platform

Plataforma propia para construir aplicaciones empresariales reutilizables (inventario, compras y ventas, administración, dashboards) a partir de una base técnica común y módulos de negocio independientes.

> **Estado: FASE 4 completada (ADR 019) y FASE 5 en cierre (ADR 030–032).** Entregados productos, categorías, variantes (ADR 020), clientes (ADR 021), proveedores (ADR 022), compras (ADR 023), ventas (ADR 024) y reportes (ADR 025), almacenes e inventario con backend NestJS, permisos RBAC, validación Zod, auditoría, pruebas y frontend Next.js en `/catalog` (con variantes), `/inventory`, `/customers`, `/suppliers`, `/purchases`, `/sales` y `/reports`. Los seis módulos aplazados tienen backend y frontend. El inventario usa movimientos con saldo derivado, rechazo de saldo negativo e idempotencia (ADR 014). Se mantienen la base de FASE 3 y el Design System de FASE 2. FASE 5 incorpora contrato OpenAPI, `packages/api-client` tipado, Changesets, CI ampliada, E2E con Playwright y publicación en GitHub Packages con scope `@saint333` (ADR 016). Los paquetes se publican compilados (`dist` + declaraciones) y su consumo está validado desde un proyecto externo (ADR 013). **FASE 6 cerrada:** CLI generador `create-saintstack-app` en `tooling/cli` con selección de plantilla y de módulos, validación de dependencias, configuración inicial en `platform.config.json`, instalación, Git y documentación (ADR 017). Verificado generando dos aplicaciones con perfiles de módulos distintos; en una de ellas se instalaron `@saint333/*` desde GitHub Packages y pasaron typecheck y build, incluidos archivos `.tsx`. **FASE 7 completada (ADR 018):** se generaron la aplicación de tienda de ropa y la de almacén de fábrica con los módulos del plan maestro, se instalaron desde GitHub Packages y pasaron typecheck y build.

## Documentación

| Documento | Contenido |
|---|---|
| [AGENTS.md](AGENTS.md) | Instrucciones permanentes para agentes de IA y reglas de trabajo |
| [DEVELOPER-PLATFORM-ARCHITECTURE.md](DEVELOPER-PLATFORM-ARCHITECTURE.md) | Arquitectura, límites de paquetes, roadmap y pendientes |
| [docs/development/setup.md](docs/development/setup.md) | Instalación local paso a paso |
| [docs/development/commands.md](docs/development/commands.md) | Comandos reales y su estado de verificación |
| [docs/development/cli.md](docs/development/cli.md) | CLI generador: comandos, composiciones y códigos de salida |
| [docs/development/generated-apps.md](docs/development/generated-apps.md) | Ciclo de vida de una aplicación generada |
| [docs/development/compositions.md](docs/development/compositions.md) | Composiciones de referencia y niveles de verificación |
| [docs/development/troubleshooting.md](docs/development/troubleshooting.md) | Problemas frecuentes y cómo resolverlos |
| [docs/architecture/modular-system.md](docs/architecture/modular-system.md) | Módulos del backend y dependencias permitidas |
| [docs/modules/core.md](docs/modules/core.md) | Endpoints y permisos de los módulos núcleo |
| [docs/modules/catalog.md](docs/modules/catalog.md) | Endpoints, permisos y frontend del catálogo (FASE 4) |
| [docs/modules/inventory.md](docs/modules/inventory.md) | Almacenes, movimientos y saldos (FASE 4) |
| [docs/modules/customers.md](docs/modules/customers.md) | Clientes de venta (FASE 4) |
| [docs/modules/suppliers.md](docs/modules/suppliers.md) | Proveedores de compra (FASE 4) |
| [docs/modules/purchases.md](docs/modules/purchases.md) | Compras y recepción en inventario (FASE 4) |
| [docs/modules/sales.md](docs/modules/sales.md) | Ventas y descuento de inventario (FASE 4) |
| [docs/modules/reports.md](docs/modules/reports.md) | Resumen agregado de negocio (FASE 4) |
| [docs/standards/conventions.md](docs/standards/conventions.md) | Estándares de código, API, Git y documentación |
| [docs/decisions/](docs/decisions/) | ADR (decisiones técnicas) |
| [plan_maestro.md](plan_maestro.md) | Visión y especificación original del proyecto |
| [docs/decisions/009-design-system.md](docs/decisions/009-design-system.md) | Arquitectura del Design System y de Storybook |
| [docs/decisions/010-backend-core.md](docs/decisions/010-backend-core.md) | Alcance y decisiones de FASE 3 (Backend Core) |
| [docs/decisions/011-phase-3-closure.md](docs/decisions/011-phase-3-closure.md) | Cierre de FASE 3 y alcance diferido |
| [docs/decisions/012-phase-4-catalog.md](docs/decisions/012-phase-4-catalog.md) | Primera porción de FASE 4: catálogo |
| [docs/decisions/013-phase-5-quality.md](docs/decisions/013-phase-5-quality.md) | FASE 5: auditoría del Design System, OpenAPI, cliente y Changesets |
| [docs/decisions/017-project-generator.md](docs/decisions/017-project-generator.md) | FASE 6: generador de proyectos `tooling/cli` y plantilla base |
| [docs/decisions/014-phase-4-inventory.md](docs/decisions/014-phase-4-inventory.md) | Inventario por movimientos, saldo derivado e idempotencia |
| [docs/decisions/015-phase-4-scope.md](docs/decisions/015-phase-4-scope.md) | Cierre de FASE 4: alcance reducido y módulos aplazados |
| [docs/decisions/019-phase-4-reopened-modules.md](docs/decisions/019-phase-4-reopened-modules.md) | Reapertura de los módulos aplazados de FASE 4 |
| [docs/decisions/020-product-variants.md](docs/decisions/020-product-variants.md) | Módulo de variantes de producto |
| [docs/decisions/021-customers.md](docs/decisions/021-customers.md) | Módulo de clientes |
| [docs/decisions/022-suppliers.md](docs/decisions/022-suppliers.md) | Módulo de proveedores |
| [docs/decisions/023-purchases.md](docs/decisions/023-purchases.md) | Módulo de compras |
| [docs/decisions/024-sales.md](docs/decisions/024-sales.md) | Módulo de ventas |
| [docs/decisions/025-reports.md](docs/decisions/025-reports.md) | Módulo de reportes |
| [docs/decisions/030-esm-paquetes-publicados.md](docs/decisions/030-esm-paquetes-publicados.md) | ESM normalizado en los paquetes publicados |
| [docs/decisions/031-cierre-identidad-composiciones.md](docs/decisions/031-cierre-identidad-composiciones.md) | Grupo de identidad y cierre de modelos |
| [docs/decisions/032-distribucion-cli.md](docs/decisions/032-distribucion-cli.md) | Distribución del CLI desde el repositorio |

## Stack

Next.js, React, TypeScript (strict), Tailwind CSS, shadcn/ui, NestJS, PostgreSQL, Prisma, pnpm Workspaces, Turborepo, Docker Compose, GitHub Actions, Changesets. Detalle completo en [AGENTS.md §2](AGENTS.md).

## Principios

- Monolito modular en el backend; sin microservicios.
- Cada aplicación generada es independiente (repositorio, base de datos, entorno y despliegue propios).
- Los paquetes compartidos se extraen solo cuando su responsabilidad y contratos son estables.

## Requisitos de entorno previstos

Node.js 24, pnpm 11.24.0, Docker y Git. Ver [setup.md](docs/development/setup.md).

## Design System

- Tokens semánticos y temas en `packages/design-system/src/tokens.css`.
- Primitivas, compuestos, gráficos y tema en `packages/ui`.
- Layouts de aplicación en `packages/layouts`.
- Storybook único en `.storybook/`, con historias junto a cada componente.

```bash
pnpm run storybook        # Storybook en http://localhost:6006
pnpm run build:storybook  # Build estático en storybook-static/
```

## Cliente API

`packages/api-client` se genera desde el contrato OpenAPI de `apps/api` y expone un cliente
tipado con `openapi-fetch`. No importa Prisma ni lee variables de entorno.

```bash
pnpm run openapi:export    # Compila la API y escribe packages/api-client/openapi.json
pnpm run openapi:generate  # Genera los tipos del cliente
pnpm run openapi:check     # Verifica que contrato y cliente estén sincronizados
```

## Generador de proyectos

`create-saintstack-app` (`tooling/cli`) compone un proyecto independiente (backend NestJS, web Next.js,
Prisma y migraciones reales, seed, navegación y configuración) a partir de la selección de módulos.
Se ejecuta desde el repositorio (ADR 032) o desde npm con `npx create-saintstack-app@latest`
(ADR 038, ADR 043); la versión `0.1.1` está en staged publishing y aún requiere aprobación con 2FA.
El lifecycle sigue ejecutándose desde el repositorio.

```bash
pnpm --filter create-saintstack-app run build
node tooling/cli/dist/index.js --plan --modules=core,products
node tooling/cli/dist/index.js mi-app --modules=core,products --out=..
```

Opciones: `--template=app`, `--modules=a,b` (por defecto `core`), `--tenancy=single|multi`,
`--preview`, `--plan`, `--validate-config`, `--no-git` y `--no-install`. El grupo de identidad añade
los módulos de autenticación que falten (ADR 031). Código `1`: no se escribió nada; código `2`: el
proyecto se escribió pero falló la instalación. Guías:
[CLI](docs/development/cli.md), [aplicaciones generadas](docs/development/generated-apps.md) y
[composiciones](docs/development/compositions.md).

## Paquetes publicados

`@saint333/ui`, `@saint333/layouts` y `@saint333/api-client` se publican compilados (`dist` + `.d.ts`)
en GitHub Packages. Un proyecto externo los consume con `@tailwindcss/postcss` y una sola hoja:

```tsx
import { Button } from "@saint333/ui";
import { DashboardLayout } from "@saint333/layouts";
import "@saint333/layouts/styles.css";
```

Detalles de versiones y consumo en [comandos](docs/development/commands.md) y [ADR 013](docs/decisions/013-phase-5-quality.md).

## Próximo paso

FASE 4 reabierta (ADR 019): variantes (ADR 020), clientes (ADR 021), proveedores (ADR 022) y
compras (ADR 023), ventas (ADR 024) y reportes (ADR 025) completan los seis módulos aplazados. Cada incremento se implementó de uno en uno, con su propio ADR de diseño,
pruebas y verificación antes de pasar al siguiente. Pendientes conscientes: los
flujos E2E de gestión de usuarios y permisos (no hay UI de usuarios todavía), recuperación de
contraseña autoservicio cuando se elija proveedor de email (ADR 011) y aislamiento multi-tenant
(ADR 006).

# Developer Platform

Plataforma propia para construir aplicaciones empresariales reutilizables (inventario, compras y ventas, administración, dashboards) a partir de una base técnica común y módulos de negocio independientes.

> **Estado: FASE 4 cerrada (alcance reducido, ADR 015) y FASE 5 verificada.** Productos, categorías, almacenes e inventario con backend NestJS, permisos RBAC, validación Zod, auditoría, pruebas y frontend Next.js en `/catalog` e `/inventory`. El inventario usa movimientos con saldo derivado, rechazo de saldo negativo e idempotencia (ADR 014). Se mantienen la base de FASE 3 y el Design System de FASE 2. FASE 5 incorpora contrato OpenAPI, `packages/api-client` tipado, Changesets, CI ampliada, E2E con Playwright y publicación en GitHub Packages con scope `@saint333` (ADR 016).

## Documentación

| Documento | Contenido |
|---|---|
| [AGENTS.md](AGENTS.md) | Instrucciones permanentes para agentes de IA y reglas de trabajo |
| [DEVELOPER-PLATFORM-ARCHITECTURE.md](DEVELOPER-PLATFORM-ARCHITECTURE.md) | Arquitectura, límites de paquetes, roadmap y pendientes |
| [docs/development/setup.md](docs/development/setup.md) | Instalación local paso a paso |
| [docs/development/commands.md](docs/development/commands.md) | Comandos reales y su estado de verificación |
| [docs/development/troubleshooting.md](docs/development/troubleshooting.md) | Problemas frecuentes y cómo resolverlos |
| [docs/architecture/modular-system.md](docs/architecture/modular-system.md) | Módulos del backend y dependencias permitidas |
| [docs/modules/core.md](docs/modules/core.md) | Endpoints y permisos de los módulos núcleo |
| [docs/modules/catalog.md](docs/modules/catalog.md) | Endpoints, permisos y frontend del catálogo (FASE 4) |
| [docs/modules/inventory.md](docs/modules/inventory.md) | Almacenes, movimientos y saldos (FASE 4) |
| [docs/standards/conventions.md](docs/standards/conventions.md) | Estándares de código, API, Git y documentación |
| [docs/decisions/](docs/decisions/) | ADR (decisiones técnicas) |
| [plan_maestro.md](plan_maestro.md) | Visión y especificación original del proyecto |
| [docs/decisions/009-design-system.md](docs/decisions/009-design-system.md) | Arquitectura del Design System y de Storybook |
| [docs/decisions/010-backend-core.md](docs/decisions/010-backend-core.md) | Alcance y decisiones de FASE 3 (Backend Core) |
| [docs/decisions/011-phase-3-closure.md](docs/decisions/011-phase-3-closure.md) | Cierre de FASE 3 y alcance diferido |
| [docs/decisions/012-phase-4-catalog.md](docs/decisions/012-phase-4-catalog.md) | Primera porción de FASE 4: catálogo |
| [docs/decisions/013-phase-5-quality.md](docs/decisions/013-phase-5-quality.md) | FASE 5: auditoría del Design System, OpenAPI, cliente y Changesets |
| [docs/decisions/014-phase-4-inventory.md](docs/decisions/014-phase-4-inventory.md) | Inventario por movimientos, saldo derivado e idempotencia |
| [docs/decisions/015-phase-4-scope.md](docs/decisions/015-phase-4-scope.md) | Cierre de FASE 4: alcance reducido y módulos aplazados |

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

## Próximo paso

Ejecutar la primera publicación real en GitHub Packages y añadir build con `dist` y declaraciones a
`ui`, `layouts` y `api-client`. Después puede iniciarse la FASE 6 (CLI generador).

Los módulos aplazados de la FASE 4 (variantes, clientes, proveedores, compras, ventas y
reportes) están en [ADR 015](docs/decisions/015-phase-4-scope.md). Pendientes conscientes: los
flujos E2E de gestión de usuarios y permisos (no hay UI de usuarios todavía), recuperación de
contraseña autoservicio cuando se elija proveedor de email (ADR 011) y aislamiento multi-tenant
(ADR 006).

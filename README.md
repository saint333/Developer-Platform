# Developer Platform

Plataforma propia para construir aplicaciones empresariales reutilizables (inventario, compras y ventas, administración, dashboards) a partir de una base técnica común y módulos de negocio independientes.

> **Estado: FASE 4 en curso y primera porción de FASE 5 completada.** Catálogo de **categorías y productos** con backend NestJS, permisos RBAC, validación Zod, auditoría, pruebas de servicio y frontend Next.js en `/catalog`. Se mantienen la base de FASE 3 (autenticación con cookies HttpOnly y refresh rotativo, usuarios, roles, permisos, archivos, notificaciones, Swagger y health) y el Design System de FASE 2. FASE 5 incorpora contrato OpenAPI, `packages/api-client` tipado, Changesets y CI ampliada; publicación privada y E2E siguen pendientes.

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
| [docs/standards/conventions.md](docs/standards/conventions.md) | Estándares de código, API, Git y documentación |
| [docs/decisions/](docs/decisions/) | ADR (decisiones técnicas) |
| [plan_maestro.md](plan_maestro.md) | Visión y especificación original del proyecto |
| [docs/decisions/009-design-system.md](docs/decisions/009-design-system.md) | Arquitectura del Design System y de Storybook |
| [docs/decisions/010-backend-core.md](docs/decisions/010-backend-core.md) | Alcance y decisiones de FASE 3 (Backend Core) |
| [docs/decisions/011-phase-3-closure.md](docs/decisions/011-phase-3-closure.md) | Cierre de FASE 3 y alcance diferido |
| [docs/decisions/012-phase-4-catalog.md](docs/decisions/012-phase-4-catalog.md) | Primera porción de FASE 4: catálogo |
| [docs/decisions/013-phase-5-quality.md](docs/decisions/013-phase-5-quality.md) | FASE 5: auditoría del Design System, OpenAPI, cliente y Changesets |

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

Continuar la FASE 4 con variantes de producto, clientes, proveedores, almacenes, inventario,
compras, ventas y reportes. El alcance está en
[DEVELOPER-PLATFORM-ARCHITECTURE.md](DEVELOPER-PLATFORM-ARCHITECTURE.md) §7 y las decisiones
del catálogo en [ADR 012](docs/decisions/012-phase-4-catalog.md).

Para cerrar FASE 5 faltan el registry privado, la publicación, E2E con Playwright y adaptar
`apps/web` al cliente generado. Pendientes conscientes: recuperación de contraseña autoservicio
cuando se elija proveedor de email (ADR 011) y aislamiento multi-tenant (ADR 006).

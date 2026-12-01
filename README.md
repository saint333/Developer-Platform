# Developer Platform

Plataforma propia para construir aplicaciones empresariales reutilizables (inventario, compras y ventas, administración, dashboards) a partir de una base técnica común y módulos de negocio independientes.

> **Estado: FASE 3 (Backend Core) completada.** `apps/api` (NestJS + Prisma + PostgreSQL) incluye autenticación con cookies HttpOnly y refresh rotativo, sesiones revocables, cambio de contraseña, CRUD de usuarios, roles y permisos, RBAC verificado en backend, auditoría, archivos (subida, metadatos, descarga y borrado), notificaciones, Swagger en `/docs` y health checks. `apps/web` (Next.js) y los paquetes `design-system`, `config-tailwind`, `ui` y `layouts` se mantienen de la FASE 2.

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
| [docs/standards/conventions.md](docs/standards/conventions.md) | Estándares de código, API, Git y documentación |
| [docs/decisions/](docs/decisions/) | ADR (decisiones técnicas) |
| [plan_maestro.md](plan_maestro.md) | Visión y especificación original del proyecto |
| [docs/decisions/009-design-system.md](docs/decisions/009-design-system.md) | Arquitectura del Design System y de Storybook |
| [docs/decisions/010-backend-core.md](docs/decisions/010-backend-core.md) | Alcance y decisiones de FASE 3 (Backend Core) |
| [docs/decisions/011-phase-3-closure.md](docs/decisions/011-phase-3-closure.md) | Cierre de FASE 3 y alcance diferido |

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

## Próximo paso

FASE 4: módulos de negocio (productos, categorías, variantes, clientes, proveedores,
almacenes, inventario, compras, ventas y reportes). Antes de iniciarla, revisar el alcance en
[DEVELOPER-PLATFORM-ARCHITECTURE.md](DEVELOPER-PLATFORM-ARCHITECTURE.md) §7.

Pendientes conscientes de fases posteriores: cliente API y contratos generados (FASE 5),
recuperación de contraseña autoservicio cuando se elija proveedor de email (ADR 011) y
aislamiento multi-tenant (ADR 006).

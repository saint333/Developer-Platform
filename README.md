# Developer Platform

Plataforma propia para construir aplicaciones empresariales reutilizables (inventario, compras y ventas, administración, dashboards) a partir de una base técnica común y módulos de negocio independientes.

> **Estado: FASE 1–7 completadas sin fase nueva abierta.** La plataforma entrega el backend
> NestJS del monolito modular, el frontend Next.js, el Design System, los 19 módulos del catálogo
> (9 núcleo y 10 de negocio), el CLI `create-saintstack-app` y el ciclo de vida de las aplicaciones
> generadas. Cada aplicación generada es un proyecto independiente con su base de datos, sus
> migraciones, su seed, su Docker y su CI. Los ADR 001–046 documentan las decisiones; los informes
> en `docs/audits/` registran la evidencia. Dictamen vigente: **APROBADA CON RESTRICCIONES para
> desarrollo y validación; NO APROBADA PARA PRODUCCIÓN** (falta despliegue real con TLS,
> monitorización y alertas desplegadas, y medición de carga).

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
(ADR 038, ADR 043); la versión `0.1.1` está publicada en npm como `latest`. El lifecycle sigue
ejecutándose desde el repositorio.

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

## Requisitos para instalar una aplicación generada

Los paquetes de runtime (`@saint333/ui`, `@saint333/layouts`, `@saint333/api-client`) están en
**GitHub Packages**, un registro con acceso restringido. Para instalar una aplicación generada
necesitas una cuenta de GitHub con acceso al paquete y un token con `read:packages` en el `.npmrc`
de tu usuario (nunca en el `.npmrc` del proyecto):

```text
@saint333:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=<token con read:packages>
```

Sin ese acceso la instalación falla aunque el generador se haya instalado desde npm público. Las
alternativas (publicar los paquetes en npm público o vendorizarlos) están evaluadas en
[ADR 045](docs/decisions/045-distribucion-paquetes-runtime.md) y no están implementadas.

## Qué está implementado

- Autenticación con cookies `HttpOnly`, access token corto, refresh rotativo con detección de
  reutilización y revocación inmediata; RBAC por organización; auditoría; archivos; notificaciones.
- Módulos de negocio: categorías, productos, variantes, almacenes, inventario por movimientos,
  clientes, proveedores, compras, ventas y reportes, con permisos `recurso.acción`.
- Multiempresa: `TENANCY_MODE` `single`/`multi`, `X-Organization-Id` validado contra la membresía,
  claves únicas y foráneas compuestas por organización.
- Contrato OpenAPI exportable, `@saint333/api-client` generado y `openapi:check` como verificación.
- CLI generador por composición de módulos, con `--plan`, `--preview` y validación de dependencias.
- Ciclo de vida: `doctor`, `outdated`, `diff`, `upgrade` y `verify-backup`, con backups restaurados
  en una base temporal antes de autorizar una migración destructiva.
- Observabilidad mínima: `X-Request-Id`, logs JSON de Pino y métricas RED en `/health/metrics`, con
  reglas de Prometheus y dashboard versionados.
- Perfil de producción en cada aplicación generada: Dockerfiles multi-stage, Compose de producción,
  healthchecks y CI.

## Limitaciones abiertas

1. **Aislamiento en base de datos.** Implementado: RLS por organización en 18 tablas con `FORCE`,
   rol de runtime sin privilegios y contexto obligatorio (ADR 046, `docs/development/rls.md`), con
   el job `rls-isolation` en verde. Queda pendiente ejecutar el E2E por UI con RLS activa y cubrir
   la composición `comercio` en la matriz semanal (AUD-013 parcialmente resuelto).
2. **Producción no desplegada.** No hay entorno real con TLS, secretos, backups automáticos ni
   monitorización desplegada; las alertas no se han probado con una notificación real.
3. **Distribución de los paquetes de runtime.** Siguen en GitHub Packages, así que un usuario externo
   necesita acceso (ADR 045).
4. **Ciclo de vida desde npm.** `diff` y `upgrade` necesitan las etiquetas del repositorio, por lo
   que se ejecutan desde el monorepo (ADR 038).
5. **Cobertura.** El recorrido E2E por navegador cubre autenticación, selector de organización y el
   flujo de negocio. La gestión de usuarios y permisos no tiene interfaz propia; su E2E se ejecuta
   contra la API administrativa (`e2e/users-and-permissions.spec.ts`).
6. **Sin proveedor de email:** no hay recuperación de contraseña autoservicio (ADR 011).

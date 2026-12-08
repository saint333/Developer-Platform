# ADR 026: Multiempresa (single y multi-tenant con aislamiento por organización)

- **Estado:** Aceptado
- **Fecha:** 2026-12-04
- **Sustituye:** la diferencia de multi-tenant de [ADR 006](006-multitenancy.md)

## Decisión

La API soporta dos modos, elegidos con `TENANCY_MODE` (`single` por defecto, `multi`), validado al arrancar con `loadEnv`.

- **single:** existe una organización predeterminada (`DEFAULT_ORGANIZATION_ID = 00000000-0000-4000-8000-000000000001`, slug `default`). No hay selector; todas las peticiones usan esa organización.
- **multi:** cada petición debe llevar la cabecera `X-Organization-Id` con un UUID. El backend valida que el usuario tiene una membresía `ACTIVE` en esa organización; si no, responde 403. Sin cabecera válida responde 400.

El aislamiento se aplica en la aplicación, no en la base de datos:

- `OrganizationContextService.resolve` es el único punto que deriva `organizationId` y los permisos del usuario dentro de esa organización. Nunca se confía en un `organizationId` enviado por el cliente en el cuerpo ni en la consulta.
- Todas las entidades de negocio (productos, categorías, variantes, almacenes, inventario, clientes, proveedores, compras, ventas, reportes) llevan `organizationId` obligatorio.
- Los servicios reciben `organizationId` como primer argumento. Las búsquedas por id usan `findFirst({ where: { id, organizationId } })`; un id de otra organización responde 404.
- Las unicidades son compuestas por organización: `sku`, `code`, `number`, `slug` e `idempotencyKey`.
- Las referencias entre entidades usan claves foráneas compuestas `(organization_id, referencia)`. La base de datos rechaza, por ejemplo, una venta que apunte a un cliente de otra organización.
- Los roles son un catálogo global; las asignaciones (`UserRole`) llevan `organizationId`, así que los permisos son por organización.
- La identidad `User` es global. La pertenencia a una organización vive en `OrganizationMember` (única por `organizationId` + `userId`).
- La auditoría y los archivos registran `organizationId`; un archivo de otra organización responde 404.

Endpoints de solo lectura para el selector:

- `GET /organizations/context`: modo de tenancy y si el selector está activo (solo en `multi`).
- `GET /organizations/me`: organizaciones activas con membresía `ACTIVE` del usuario autenticado.

En el frontend, el selector aparece solo en modo multi. La organización elegida se guarda en `sessionStorage` (nunca en `localStorage` ni en cookies) y se envía como `X-Organization-Id` en cada petición desde `AuthProvider`.

## Migraciones

- Una migración inicial (`20261204120000_add_multi_tenancy`) crea `Organization` y `OrganizationMember`, añade `organizationId` a las tablas existentes con backfill a la organización predeterminada, verifica que no queden filas sin organización y aplica `NOT NULL`, índices, unicidades compuestas y claves foráneas compuestas.
- Los usuarios existentes pasan a ser miembros `ACTIVE` de la organización predeterminada.
- La migración se escribió a mano en un único SQL. El SQL que sugería `prisma migrate diff` se descartó por ser destructivo (reconstruía tablas con pérdida de datos).
- Una migración posterior (`20261204130000_variants_cascade_product`) restaura `ON DELETE CASCADE` de variantes a su producto, que la primera migración había cambiado.
- Las claves foráneas compuestas usan `ON DELETE RESTRICT`, salvo las cascadas de cabecera a línea y de producto a variante.
- El seed es idempotente y crea la organización predeterminada, la membresía y el rol del usuario inicial.

## Alternativas evaluadas

- **Base de datos por organización:** aislamiento fuerte, pero migraciones y operación costosas. Descartada: el producto ya usa una base por aplicación generada.
- **PostgreSQL Row-Level Security (RLS):** defensa adicional válida, pero requiere configurar en cada transacción la organización activa (`SET LOCAL`) y es incompatible con el pool y con Prisma tal como se usa aquí sin un diseño de compatibilidad. **Decisión: no implementar RLS en esta fase.** Se evaluará en un ADR propio con su diseño de transacciones y pool.
- **Filtrar solo en el frontend:** descartada por inseguridad.

## Motivo

Un SaaS multi-tenant necesita el aislamiento en la capa de datos y de autorización. Aplicarlo en la aplicación, con una única fuente de contexto y pruebas de integración contra PostgreSQL, es suficiente y evita dependencias de infraestructura todavía no justificadas.

## Verificación

- Pruebas de integración de aislamiento (`organization-isolation.integration.spec.ts`, 14 pruebas): lectura, modificación, desactivación, IDs ajenos, almacenes ajenos, relaciones cross-tenant, stock y reportes, en modo `single` y `multi`.
- Migración aplicada sobre base vacía y sobre base con datos previos (backfill verificado).

## Consecuencias

- Cada nuevo módulo de negocio debe recibir `organizationId` como primer argumento y filtrar todas sus consultas por él.
- Un cambio de modo (`single` → `multi`) no requiere migración de datos, pero la cabecera pasa a ser obligatoria.
- RLS queda como defensa adicional pendiente, con un ADR propio.
- Las organizaciones no tienen pantallas de administración en esta fase; se crean por datos o seed.

## Addendum (2026-12-08)

- **Valor por defecto de `TENANCY_MODE`:** `multi`. Una instalación de una sola empresa funciona igualmente: el usuario es miembro de la organización predeterminada, el frontend la selecciona al iniciar sesión y el selector no aparece porque solo hay una membresía. Para forzar el modo anterior, `TENANCY_MODE=single` en `.env`.
- **Identidad global y administración:** la identidad (`User`) es global, pero un administrador de una organización no puede cambiar contraseña ni estado de un usuario que sea miembro `ACTIVE` de otra; el propio usuario sí puede actualizar su perfil. Está implementado en `users.service.ts` y cubierto por pruebas de unidad e integración.
- **Notificaciones:** pertenecen al usuario, no a la organización (`notifications` no tiene `organization_id`). Un mismo usuario ve sus notificaciones en cualquiera de sus organizaciones; no hay fuga de datos de negocio porque el registro es suyo. Se mantiene así deliberadamente.
- **Arranque del contexto:** el descubrimiento de organizaciones usa una vía de solo identidad. Ver ADR 027.

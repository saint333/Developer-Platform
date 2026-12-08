# Sistema modular del backend

Documento operativo de la FASE 3. La visión general y el roadmap están en
[DEVELOPER-PLATFORM-ARCHITECTURE.md](../../DEVELOPER-PLATFORM-ARCHITECTURE.md); las reglas
permanentes, en [AGENTS.md](../../AGENTS.md).

## Módulos y responsabilidades

| Módulo | Responsabilidad | API pública relevante |
|---|---|---|
| `auth` | Login, refresh rotativo, logout, sesiones y cambio de contraseña | `AuthService`, `SessionService` |
| `users` | Perfil propio y administración de usuarios | `UsersService` |
| `roles` | Roles configurables, permisos por rol y asignación a usuarios | `RolesService` |
| `permissions` | Catálogo de permisos `recurso.acción` | `PermissionsService` |
| `audit` | Registro de acciones sensibles | `AuditService.record` |
| `files` | Subida, metadatos, descarga y borrado con almacenamiento abstraído | `FilesService` |
| `notifications` | Notificaciones internas por usuario | `NotificationsService` |
| `health` | Estado del proceso y de la base de datos | Endpoints `/health` y `/health/ready` |
| `categories` | Categorías del catálogo, slug único y estado | `CategoriesService` |
| `products` | Productos, SKU, precio, coste, categoría y estado | `ProductsService` |
| `variants` | Variantes con SKU global y precio heredado (ADR 020) | `VariantsService` |
| `warehouses` | Almacenes de inventario | `WarehousesService` |
| `inventory` | Movimientos y saldo derivado (ADR 014) | `InventoryService` |
| `customers` | Clientes (ADR 021) | `CustomersService` |
| `suppliers` | Proveedores (ADR 022) | `SuppliersService` |
| `purchases` | Compras y recepción (ADR 023) | `PurchasesService` |
| `sales` | Ventas y confirmación (ADR 024) | `SalesService` |
| `reports` | Resumen compuesto de solo lectura (ADR 025) | `ReportsService` |
| `organizations` | Organizaciones, membresías y contexto de tenancy (ADR 026 y 027) | `OrganizationContextService` |

La definición formal de cada módulo (dependencias, artefactos, permisos, tenancy y tests) está en
su manifiesto y se documenta en [module-contracts.md](module-contracts.md).

## Dependencias permitidas

```text
auth ──► users (identidad y credenciales)
roles ──► users (verificación y asignación), permissions (catálogo)
users ──► (administración de usuarios)
files ──► (sin dependencias de negocio)
notifications ◄── otros módulos (creación de notificaciones)
audit ◄── otros módulos (registro de acciones)
health ──► Prisma
products ──► categories (validación de la categoría vía `ensureExists`)
variants ──► products
inventory ──► products, warehouses
purchases ──► products, suppliers, warehouses, inventory
sales ──► products, customers, warehouses, inventory
reports ──► sales, purchases, inventory
auth ──► organizations (contexto de tenancy y descubrimiento)
```

El catálogo de `@saint333/module-catalog` es la fuente verificable de estas aristas.

- La comunicación entre módulos es por servicios públicos exportados en su `index.ts` o por
  eventos cuando existan. `roles` usa `UsersService` y `PermissionsService`, y `products` usa
  `CategoriesService.ensureExists`; ninguno consulta las tablas del otro módulo.
- **Excepción documentada (ADR 011):** `auth` lee el modelo `User` y la relación de permisos
  para autenticar y autorizar en una sola consulta. Las escrituras de perfil y credenciales
  pasan por `users` y `auth` respectivamente.
- `common/security` es un módulo global con `PasswordService`; evita el ciclo
  `users → auth` que existía cuando el servicio vivía en `auth`.
- Los controladores no usan Prisma. Validan, llaman a un servicio y devuelven un DTO.
- Las operaciones compuestas (crear rol con permisos, reemplazar permisos, borrar archivo)
  usan transacciones o un orden explícito que no deja estado parcial.

## Seguridad y autorización

- `JwtStrategy` valida el access token, exige una sesión activa y carga los permisos del
  usuario en cada petición.
- `PermissionsGuard` + `@RequirePermissions()` aplican RBAC en el backend.
- Los endpoints con cookies (`/auth/refresh`, `/auth/logout`) exigen CSRF de doble envío y
  validación de `Origin`.
- Los listados y operaciones por usuario filtran por el `userId` del token, nunca por un
  identificador enviado por el cliente.
- Los archivos ajenos exigen `files.read` o `files.delete`; el propietario accede a los suyos.
- Logs y respuestas de error no incluyen tokens, cookies, contraseñas ni detalles de Prisma.

## Añadir un módulo

1. Crear `modules/<nombre>/` con solo las capas que necesite (AGENTS §8).
2. Exportar la API pública en `index.ts`.
3. Registrar el módulo en `app.module.ts`; si necesita `PasswordService`, ya está disponible
   por `SecurityModule` global.
4. Declarar permisos en el seed y proteger cada endpoint.
5. Añadir DTO de entrada/salida, documentación Swagger y tests.
6. Declarar el manifiesto en `tooling/module-catalog/src/manifests/` y añadirlo al catálogo (ADR 028).
7. Documentar la dependencia en este archivo y en el ADR de la fase si es estructural.

## Multiempresa (ADR 026)

- Todos los módulos de negocio reciben `organizationId` como primer argumento de sus servicios y filtran cada consulta por él.
- El contexto (`organizationId` y permisos) se resuelve solo en `OrganizationContextService`, dentro del módulo `organizations`. Ningún otro módulo lee la cabecera `X-Organization-Id`.
- Los módulos no consultan tablas de otros módulos; la pertenencia a una organización se comprueba con `OrganizationMember` a través del servicio de contexto.

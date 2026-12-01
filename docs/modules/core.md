# Módulos núcleo (FASE 3)

Referencia de endpoints y permisos del Backend Core. La API se documenta también en Swagger,
disponible en `/docs` cuando el servidor está arrancado.

## `auth`

| Método | Ruta | Acceso | Notas |
|---|---|---|---|
| `POST` | `/auth/login` | Público, rate limited | Devuelve access token y cookies `HttpOnly` de refresh + CSRF |
| `POST` | `/auth/refresh` | Cookie de refresh + CSRF | Rota el refresh token; reutilizar uno revocado revoca la familia |
| `POST` | `/auth/logout` | Cookie de refresh + CSRF | Revoca la sesión y limpia cookies |
| `GET` | `/auth/sessions` | Autenticado | Sesiones activas del propio usuario, con marca `current` |
| `DELETE` | `/auth/sessions/:id` | Autenticado, sesión propia | Revoca una sesión del usuario |
| `POST` | `/auth/change-password` | Autenticado | Verifica la contraseña actual y revoca las demás sesiones |

Las contraseñas usan Argon2id. El access token es corto y el refresh es rotativo, se guarda
hasheado y nunca se devuelve en el cuerpo de la respuesta.

## `users`

| Método | Ruta | Permiso |
|---|---|---|
| `GET` | `/users/me` | Autenticado |
| `PATCH` | `/users/me` | Autenticado (nombre) |
| `GET` | `/users?page=&pageSize=&search=` | `users.read` |
| `GET` | `/users/:id` | `users.read` |
| `POST` | `/users` | `users.create` |
| `PATCH` | `/users/:id` | `users.update` |
| `PATCH` | `/users/:id/status` | `users.update` |

Los emails se normalizan a minúsculas. Un email duplicado responde `409` sin exponer detalles
de Prisma. Crear, editar, desactivar y cambiar contraseña quedan en auditoría. Un
restablecimiento administrativo (`PATCH /users/:id` con `password`) revoca las sesiones del
usuario y se audita como `user.password_reset`.

## `roles` y `permissions`

| Método | Ruta | Permiso |
|---|---|---|
| `GET` | `/roles` | `roles.read` |
| `GET` | `/roles/:id` | `roles.read` |
| `POST` | `/roles` | `roles.manage` |
| `PATCH` | `/roles/:id` | `roles.manage` |
| `PUT` | `/roles/:id/permissions` | `roles.manage` |
| `POST` | `/roles/:id/users/:userId` | `roles.manage` |
| `DELETE` | `/roles/:id/users/:userId` | `roles.manage` |
| `GET` | `/permissions` | `roles.read` |
| `POST` | `/permissions` | `roles.manage` |

Los roles son datos, no constantes. Los permisos siguen el formato `recurso.acción` y deben
existir en el catálogo antes de asignarse. Un permiso inexistente responde `400`.

Permisos iniciales del seed: `users.read`, `users.create`, `users.update`, `roles.read`,
`roles.manage`, `audit.read`, `files.upload`, `files.read`, `files.delete`.

## `files`

| Método | Ruta | Acceso |
|---|---|---|
| `POST` | `/files` | `files.upload` |
| `GET` | `/files?page=&pageSize=` | Propietario, o `files.read` |
| `GET` | `/files/:id` | Propietario, o `files.read` |
| `GET` | `/files/:id/download` | Propietario, o `files.read` |
| `DELETE` | `/files/:id` | Propietario, o `files.delete` |

Tipos permitidos: `image/png`, `image/jpeg`, `application/pdf` y `text/plain`. Tamaño máximo:
`FILES_MAX_SIZE_BYTES` (5 MB por defecto). El almacenamiento local está detrás de
`FileStorage`; el DTO público no expone la clave interna. La descarga envía
`Content-Disposition: attachment` y `X-Content-Type-Options: nosniff`.

## `notifications`

| Método | Ruta | Acceso |
|---|---|---|
| `GET` | `/notifications?page=&pageSize=` | Autenticado, solo las propias |
| `GET` | `/notifications/unread-count` | Autenticado |
| `PATCH` | `/notifications/read-all` | Autenticado |
| `PATCH` | `/notifications/:id/read` | Autenticado, solo las propias |

`NotificationsService.create(userId, input)` es la API pública para que otros módulos generen
notificaciones sin acceder a su tabla.

## `audit` y `health`

| Método | Ruta | Acceso |
|---|---|---|
| `GET` | `/audit?page=&pageSize=` | `audit.read` |
| `GET` | `/health` | Público (liveness) |
| `GET` | `/health/ready` | Público (incluye comprobación de base de datos) |

## Módulos de negocio

El catálogo de categorías y productos de FASE 4 se documenta en
[catalog.md](catalog.md).

## Fuera de alcance en FASE 3

- `organizations`: diferido con el multi-tenant (ADR 006, ADR 011).
- Recuperación de contraseña autoservicio: requiere proveedor de email (ADR 011).
- Contratos y cliente API generados: FASE 5.

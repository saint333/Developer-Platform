# 039 — Administración de organizaciones y permisos efectivos en el frontend

- **Fecha:** 2026-12-11
- **Estado:** Aceptado
- **Relacionados:** ADR 007, ADR 011, ADR 026, ADR 027, AUD-010, AUD-012, AUD-021, AUD-024

## Contexto

La auditoría integral dejó dos huecos funcionales: las organizaciones solo se podían descubrir y
seleccionar (sin editar datos ni gestionar miembros) y el frontend no conocía los permisos efectivos
del usuario, por lo que mostraba acciones que el backend rechazaba con 403. También quedaron
archivos sin propietario obligatorio y sin clave foránea, y las trazas no se podían correlacionar.

## Decisión

1. **Dos niveles de administración**, separados por permiso:
   - `organizations.read` / `organizations.manage` actúan solo sobre la organización activa
     (`/organizations/current...`). Permiten editar nombre y slug, listar, añadir, suspender,
     reactivar y retirar miembros.
   - `organizations.admin` es un permiso de plataforma reservado (`PLATFORM_ONLY_PERMISSIONS`):
     lista, crea y activa/desactiva organizaciones. Ningún rol personalizado puede recibirlo.
2. **Los miembros son cuentas ya registradas.** Se añaden por email; no hay invitaciones por correo
   mientras no exista proveedor de email (AGENTS §17). Al añadir se concede el rol de sistema
   `VIEWER` si el usuario no tenía rol en esa organización.
3. **Invariantes de integridad:** no se suspende la propia membresía, no se retira el último miembro
   activo, no se desactiva la organización predeterminada y las operaciones registran auditoría en la
   misma transacción.
4. **Permisos efectivos en el cliente.** `GET /auth/session` devuelve `userId`, `organizationId` y
   `permissions` de la organización resuelta. `AuthProvider` los carga al iniciar sesión y al cambiar
   de organización; `can(permission)` y `<Can>` ocultan navegación y acciones. El backend sigue siendo
   la autoridad: ocultar no autoriza.
5. **Archivos íntegros.** `StoredFile.organizationId` y `ownerId` pasan a `NOT NULL`, con clave foránea
   a `users` (`ON DELETE RESTRICT`). La migración elimina filas huérfanas inaccesibles antes de
   aplicar las restricciones.
6. **Correlación de peticiones.** La API genera o acepta `X-Request-Id` (formato acotado), lo usa en
   los logs de Pino y lo devuelve en la respuesta.

## Alternativas consideradas

- **Un único permiso `organizations.manage` para todo:** descartado; permitiría a un administrador de
  tenant crear o suspender otras organizaciones.
- **Invitar por email con enlaces:** aplazado hasta tener proveedor de email; requiere tokens,
  plantillas y expiración.
- **Comprobar permisos en cada componente con llamadas propias:** descartado; duplicaría peticiones y
  dejaría estados inconsistentes. El contexto de sesión es la única fuente.
- **RLS de PostgreSQL ahora:** no se adopta en este ADR; el aislamiento sigue en servicios y pruebas
  negativas (AUD-013 permanece abierto).

## Consecuencias

- Cada cambio de organización refresca permisos; durante esa ventana la UI puede mostrar el estado
  anterior, pero el backend valida siempre.
- El contrato OpenAPI crece con `/auth/session`, `/organizations/current` y sus rutas de miembros y
  plataforma; `@saint333/api-client` se regenera.
- La migración de archivos es destructiva solo para filas sin organización o propietario, que ningún
  endpoint podía leer. Debe ejecutarse con copia de seguridad en producción.
- Siguen pendientes las notificaciones por email, RLS/capa obligatoria de contexto, métricas RED y
  SLOs.

## Addendum (2026-12-13)

El punto 2 concedía `VIEWER`, pero el seed no creaba ese rol: el miembro añadido quedaba sin ningún
permiso y no podía ni consultar datos. El seed crea ahora los dos roles de sistema de forma
idempotente. `VIEWER` agrupa solo permisos de lectura de los módulos de negocio y del propio tenant
(`organizations.read`: ver organización y miembros); no incluye `users.read`, `roles.read`,
`audit.read` ni `files.read`, que son de administración. En una composición sin un módulo, su
permiso no existe y se omite.

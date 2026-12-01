# ADR 011: Cierre de FASE 3 y alcance diferido

- **Estado:** Aceptado
- **Fecha:** 2026-11-30
- **Fases afectadas:** 0, 3

## Contexto

La revisión de las fases 0 a 3 encontró huecos en el Backend Core y documentación de
FASE 0 incompleta en `docs/` (faltaban `architecture/`, `standards/` y `modules/`). También
quedaron temas de alcance sin cerrar: organizaciones, recuperación de contraseña
autoservicio y paquetes de contratos/validación.

## Decisión

1. **FASE 3 se completa** con los módulos `auth`, `users`, `roles`, `permissions`, `audit`,
   `files`, `notifications` y `health`. Se añaden:
   - CRUD de usuarios y perfil propio (`/users/me`).
   - Roles y permisos configurables en datos, con reemplazo de permisos y asignación a usuarios.
   - Listado y revocación de sesiones propias y cambio de contraseña autenticado.
   - Listado, metadatos, descarga y borrado de archivos con comprobación de propietario o
     permiso, además de la subida ya existente.
   - Creación interna de notificaciones para otros módulos, contador de no leídas y marcado
     masivo como leídas.
2. **Organizaciones se difieren.** La primera versión es de una sola empresa (ADR 006).
   La tabla y el módulo se crearán junto con el aislamiento multi-tenant, no antes; un módulo
   vacío no aporta valor y sugeriría un aislamiento inexistente.
3. **Recuperación de contraseña autoservicio se difiere** hasta elegir proveedor de email.
   Mientras tanto existen dos vías: un administrador con `users.update` asigna una contraseña
   temporal y el usuario la cambia con `POST /auth/change-password`. No se implementa un flujo
   que genere tokens de reset sin un canal seguro para entregarlos.
4. **`packages/contracts`, `packages/api-client` y `packages/validation` no se crean en esta
   fase.** Los dos primeros son FASE 5 (OpenAPI y cliente generado). El tercero se creará
   cuando existan esquemas Zod compartidos reales entre formularios; hoy los DTO de entrada
   viven en la API y no hay formularios que los reutilicen.
5. **El almacenamiento local queda detrás de `FileStorage`.** S3 u otro proveedor se añadirá
   como implementación nueva sin cambiar controladores ni servicios.
6. **El modelo `User` se comparte en lectura para autenticación.** `auth` valida credenciales,
   estado y permisos en una sola consulta; `roles` usa `UsersService` y `PermissionsService`
   y solo escribe `UserRole`, su tabla de unión. No se duplica un repositorio de usuarios que
   añadiría consultas y riesgos de inconsistencia sin aportar aislamiento real.

## Alternativas consideradas

- **Crear `organizations` vacío ahora:** descartado; no hay multi-tenant ni consumidores.
- **Reset de contraseña con token en logs o respuesta HTTP:** descartado por seguridad.
- **Crear paquetes vacíos de contratos/validación:** descartado; contradice AGENTS §3 y §4.
- **Guardar archivos en base de datos:** descartado; el sistema de archivos local es suficiente
  para desarrollo y la interfaz permite migrar a object storage.

## Consecuencias

- FASE 3 cumple sus criterios: autenticación, sesiones revocables, permisos en backend,
  auditoría, Swagger, health, pruebas de autorización y tests automatizados.
- FASE 4 puede empezar sin depender de organizaciones ni de un proveedor de email.
- La recuperación de contraseña autoservicio queda como pendiente explícito para FASE 5
  (junto con el proveedor de email) y debe registrarse en el roadmap.
- La documentación de módulos y estándares queda en `docs/modules/core.md` y
  `docs/standards/conventions.md`; la arquitectura detallada sigue en
  [DEVELOPER-PLATFORM-ARCHITECTURE.md](../../DEVELOPER-PLATFORM-ARCHITECTURE.md).

## Verificación

- `pnpm run lint`, `pnpm run typecheck`, `pnpm run test` y `pnpm run build` desde la raíz.
- Tests: 9 suites y 38 pruebas en `apps/api` (Jest), 6 archivos y 25 pruebas en
  `packages/ui` (Vitest + React Testing Library).

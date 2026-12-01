# Estándares de código y documentación

Resumen operativo. Las reglas completas y obligatorias están en [AGENTS.md](../../AGENTS.md);
este documento no las sustituye.

## TypeScript

- `strict` activo en todos los workspaces.
- Sin `any` sin justificación escrita en el código.
- Tipos explícitos en las props de componentes.
- Los paquetes no importan entidades ni tipos de Prisma.
- Imports internos del monorepo con `workspace:*` y sin ciclos.

## Backend

- Controlador delgado: validar con Zod, llamar a un servicio, devolver un DTO.
- Nunca Prisma en controladores ni entidades Prisma en respuestas HTTP.
- Errores con estructura única mediante el filtro global; sin detalles internos al cliente.
- Todo endpoint protegido declara su permiso con `@RequirePermissions`.
- Listados con `page` y `pageSize`, acotados, y búsqueda cuando aplica.
- Operaciones sensibles registradas en auditoría.
- Logs con Pino; nunca contraseñas, tokens, cookies ni secretos.

## Frontend

- Datos remotos con TanStack Query; estado global de interfaz con Zustand solo si es necesario.
- Formularios con React Hook Form + Zod.
- Sin `fetch` ni lógica de negocio dentro de componentes visuales.
- Solo tokens semánticos de `packages/design-system`; nada de colores literales.
- Componentes accesibles: Radix UI como base y estados de carga, vacío y error explícitos.

## API y base de datos

- REST versionable por recurso; Swagger actualizado en el mismo cambio.
- Paginación estándar y errores estables.
- Migraciones versionadas; nunca se edita una migración aplicada.
- Restricciones, índices y claves foráneas explícitas.
- Operaciones críticas en transacción e idempotencia donde pueda haber reintentos.

## Git

- Conventional Commits: `tipo(ámbito): descripción en imperativo`.
- Tipos: `feat`, `fix`, `refactor`, `test`, `docs`, `build`, `ci`, `chore`.
- Ámbitos: `api`, `web`, `config`, `docs`, `infra`, `root`.
- Ramas cortas desde `main`: `feat/...`, `fix/...`, `docs/...`.
- Commits pequeños; no se mezclan cambios no relacionados.

## Documentación

- Decisiones estructurales en `docs/decisions/NNN-titulo.md`, numeradas de forma consecutiva.
- La documentación se actualiza en el mismo cambio que la arquitectura.
- Enlazar en lugar de duplicar contenido.
- Los estados de verificación se actualizan solo tras ejecutar el comando.

## Verificación antes de cerrar un cambio

1. `pnpm run lint`
2. `pnpm run typecheck`
3. `pnpm run test`
4. `pnpm run build`
5. Migraciones y pruebas de integración si el cambio toca el esquema o la base de datos.

Si un comando no se puede ejecutar, se informa como limitación; no se declara verificado.

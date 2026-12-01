# ADR 012: Primera porción de FASE 4 (catálogo)

- **Estado:** Aceptado
- **Fecha:** 2026-11-30

## Contexto

La FASE 4 agrupa módulos de negocio amplios. Se necesita una primera porción vertical que
valide el patrón de módulo, permisos, validaciones y consumo desde el frontend antes de añadir
inventario, compras o ventas.

## Decisión

1. Implementar solo **categorías y productos** como primera porción de la FASE 4.
2. Modelar `Category` y `Product` en Prisma con estado `isActive`, slug/SKU únicos y auditoría.
3. **No añadir una columna de stock.** El stock se derivará de movimientos de inventario en una
   porción posterior, con transacciones e idempotencia.
4. Validar las entradas con Zod en DTOs locales de la API y reutilizar esquemas equivalentes en
   los formularios web. No se crea `packages/validation` todavía: exigiría un build consumible
   por NestJS sin un segundo consumidor real.
5. Exponer los endpoints con `JwtAuthGuard` + `PermissionsGuard` y permisos
   `categories.*` / `products.*` declarados en el seed.
6. Productos valida la categoría mediante `CategoriesService.ensureExists`; no consulta la tabla
   de otro módulo.
7. En el frontend, usar TanStack Query, React Hook Form + Zod y los paquetes `ui`/`layouts`.
   Mientras no exista una UI de autenticación dedicada, `/catalog` incluye login y mantiene el
   access token solo en memoria, renovándolo con la cookie de refresh y CSRF.
8. No hay borrado físico: los endpoints `/status` activan o desactivan registros.

## Alternativas consideradas

- **Incluir inventario en la misma porción:** se descarta para no mezclar el catálogo con
  movimientos, concurrencia y transacciones antes de validar el patrón básico.
- **Crear `packages/validation` ahora:** se pospone hasta que exista un consumidor estable y se
  resuelva su estrategia de build.
- **Borrado físico de categorías/productos:** se descarta para no romper referencias históricas
  ni auditoría.

## Consecuencias

- El catálogo queda operativo de extremo a extremo con RBAC y pruebas de servicio.
- Inventario, variantes y el resto de módulos de negocio siguen pendientes en FASE 4.
- La UI de catálogo depende de la API local en `NEXT_PUBLIC_API_URL` y de credenciales válidas
  para probar el flujo autenticado.

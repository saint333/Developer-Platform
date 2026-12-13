# Cobertura RLS por tabla (AUD-013)

Generado y verificado con `pnpm run db:check-rls` (`apps/api/scripts/check-rls-coverage.ts`) contra
PostgreSQL 17 real, migración `20261213090000_rls_multi_tenant` aplicada, rol de runtime
`app_runtime`.

Resultado: **22 modelos clasificados, 18 tablas con RLS y FORCE**, 4 tablas globales justificadas.
El script termina con código distinto de cero si un modelo con `organization_id` se queda sin RLS,
sin `FORCE ROW LEVEL SECURITY`, sin política o sin `GRANT` para el rol de runtime.

## Tablas protegidas (18)

| Tabla | Modelo Prisma | Políticas | Lectura | Escritura |
|---|---|---|---|---|
| `roles` | Role | 2 | `app.current_org()` | `WITH CHECK` |
| `user_roles` | UserRole | 2 | `app.current_org()` | `WITH CHECK` |
| `organization_members` | OrganizationMember | 2 | `app.current_org()` | `WITH CHECK` |
| `role_permissions` | RolePermission | 2 | `app.current_org()` | `WITH CHECK` |
| `audit_logs` | AuditLog | 2 | org del contexto **o** `organization_id IS NULL` con contexto vacío | `WITH CHECK` |
| `notifications` | Notification | 3 | org del contexto **y** usuario del contexto para las propias | `WITH CHECK` |
| `categories` | Category | 1 | `app.current_org()` | `WITH CHECK` |
| `products` | Product | 1 | `app.current_org()` | `WITH CHECK` |
| `product_variants` | ProductVariant | 1 | `app.current_org()` | `WITH CHECK` |
| `warehouses` | Warehouse | 1 | `app.current_org()` | `WITH CHECK` |
| `inventory_movements` | InventoryMovement | 1 | `app.current_org()` | `WITH CHECK` |
| `files` | StoredFile | 1 | org del contexto (propietario obligatorio a nivel de aplicación) | `WITH CHECK` |
| `customers` | Customer | 1 | `app.current_org()` | `WITH CHECK` |
| `suppliers` | Supplier | 1 | `app.current_org()` | `WITH CHECK` |
| `purchases` | Purchase | 1 | `app.current_org()` | `WITH CHECK` |
| `purchase_lines` | PurchaseLine | 1 | org del contexto (sin `organization_id` propio: la obtiene del padre) | `WITH CHECK` vía padre |
| `sales` | Sale | 1 | `app.current_org()` | `WITH CHECK` |
| `sale_lines` | SaleLine | 1 | org del contexto (sin `organization_id` propio: la obtiene del padre) | `WITH CHECK` vía padre |

Las 18 tablas tienen además `FOREIGN KEY` compuesta `(organization_id, id)` o `(organization_id,
<parent>_id)` hacia su padre, de modo que no puede existir un hijo de una organización cuyo padre
pertenezca a otra. Las líneas de compra y de venta heredan la organización por esa clave.

## Tablas globales sin RLS (4, justificadas)

| Tabla | Modelo | Motivo |
|---|---|---|
| `users` | User | La identidad es global: el login busca por email antes de conocer la organización. Sus datos se devuelven filtrados por membresía. |
| `sessions` | Session | El refresh busca por hash antes de tener organización. Cada sesión está ligada a un `user_id`. |
| `organizations` | Organization | Catálogo de organizaciones; la pertenencia se comprueba en `organization_members`, que sí tiene RLS. |
| `permissions` | Permission | Catálogo global de permisos; los permisos efectivos por rol viven en `role_permissions`, con RLS. |

## Cómo se comprueba

```bash
cd apps/api
DATABASE_URL="postgresql://app_runtime:<password>@host:5432/db" \
MIGRATE_DATABASE_URL="postgresql://<owner>:<password>@host:5432/db" \
RLS_RUNTIME_ROLE=app_runtime pnpm run db:check-rls
```

Salida real (2026-12-13):

```text
Cobertura RLS correcta: 22 modelos clasificados, 18 tablas con RLS y FORCE.
```

## Riesgos residuales

- El script recorre todos los modelos del `schema.prisma`: uno nuevo sin clasificar lo detiene
  (`no está clasificado: añade su política RLS o justifícalo en GLOBAL_TABLES`). La clasificación
  vive en el propio script, así que añadir un módulo obliga a ejecutarlo.
- `audit_logs` acepta escrituras con `organization_id` nulo para los eventos de identidad
  (login, logout, refresh). Es intencionado y está cubierto por la política.
- Las aplicaciones generadas reciben la migración dividida por módulo (`<base>_rls_context` y
  `<base>_rls_<módulo>`). En un proyecto `core,products` la cobertura medida fue 13 modelos y 9
  tablas, con 7/7 tablas con `organization_id` protegidas.

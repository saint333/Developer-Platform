# Catálogo: categorías y productos (FASE 4, primera porción)

Primera porción vertical de la FASE 4. Alcance: categorías, productos y variantes; el inventario
está en [inventory.md](./inventory.md). Las decisiones estructurales están en
[ADR 012](../decisions/012-phase-4-catalog.md) y, para variantes, en
[ADR 020](../decisions/020-product-variants.md).

## Modelo de datos

- `Category`: `id`, `name`, `slug` único, `description?`, `isActive`, timestamps y relación
  `products`.
- `Product`: `id`, `sku` único, `name`, `description?`, `price Decimal(12,2)`, `cost?`,
  `categoryId?` con `onDelete: SetNull`, `isActive`, timestamps e índices por categoría y estado.
- `ProductVariant`: `id`, `productId` con `onDelete: Cascade`, `sku` único, `name`,
  `price Decimal(12,2)?` (si es nulo aplica el del producto), `isActive`, timestamps.
- **No existe una columna de stock.** El inventario se deriva de movimientos, por producto
  (ADR 014); las variantes todavía no tienen saldo propio (ADR 020).

## Endpoints

### Categorías

| Método | Ruta | Permiso |
|---|---|---|
| `GET` | `/categories?page=&pageSize=&search=&isActive=` | `categories.read` |
| `POST` | `/categories` | `categories.create` |
| `GET` | `/categories/:id` | `categories.read` |
| `PATCH` | `/categories/:id` | `categories.update` |
| `PATCH` | `/categories/:id/status` | `categories.update` |

### Productos

| Método | Ruta | Permiso |
|---|---|---|
| `GET` | `/products?page=&pageSize=&search=&categoryId=&isActive=` | `products.read` |
| `POST` | `/products` | `products.create` |
| `GET` | `/products/:id` | `products.read` |
| `PATCH` | `/products/:id` | `products.update` |
| `PATCH` | `/products/:id/status` | `products.update` |

### Variantes

| Método | Ruta | Permiso |
|---|---|---|
| `GET` | `/variants?page=&pageSize=&productId=&isActive=` | `variants.read` |
| `POST` | `/variants` | `variants.create` |
| `GET` | `/variants/:id` | `variants.read` |
| `PATCH` | `/variants/:id` | `variants.update` |
| `PATCH` | `/variants/:id/status` | `variants.update` |

Los listados devuelven `{ items, total, page, pageSize }`. No hay borrado físico: el estado se
cambia con los endpoints `/status` y se conserva el histórico de auditoría.

## Validación y reglas

- DTOs de entrada con Zod; el pipe global devuelve errores con la estructura única de la API.
- El slug se genera desde el nombre si se omite y debe ser único.
- El SKU se normaliza a mayúsculas y debe ser único.
- Precio y coste son importes no negativos con dos decimales; el coste puede ser nulo.
- `categoryId` debe existir. Productos valida la categoría mediante
  `CategoriesService.ensureExists`, sin leer su tabla directamente.
- El `productId` de una variante debe existir; Variantes valida con `ProductsService.getById`,
  sin leer la tabla de productos directamente. El SKU de la variante es único global y se
  normaliza a mayúsculas.
- Cada alta, edición y cambio de estado se registra en auditoría.

## Frontend

Rutas en `apps/web/app/catalog/`:

- `/catalog/categories`: alta/edición, búsqueda, estado y paginación.
- `/catalog/products`: alta/edición, búsqueda, filtro por categoría, estado y paginación.
- `/catalog/variants`: alta/edición, filtro por producto, estado y paginación. El precio de la
  variante es opcional: vacío hereda el del producto. El producto no se cambia al editar.

La UI usa TanStack Query para datos remotos, React Hook Form + Zod para formularios y los
componentes de `packages/ui` y `packages/layouts`. El access token se mantiene solo en memoria;
el refresh se hace con la cookie `HttpOnly` y el header CSRF. La pantalla de login es la puerta
de entrada mientras no exista una UI de autenticación dedicada.

## Fuera de alcance de esta porción

- Clientes, proveedores, compras, ventas y reportes. Se implementan de uno en uno según
  [ADR 019](../decisions/019-phase-4-reopened-modules.md).
- Stock por variante: requiere un ADR propio (ADR 020).
- Contratos y cliente API generados (FASE 5).
- `packages/validation`: los esquemas permanecen locales hasta que exista un consumidor que
  justifique el paquete y su build para NestJS.

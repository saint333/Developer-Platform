# ADR 020: Módulo de Variantes de producto

> Frontend añadido en `apps/web/features/catalog/variant-form.tsx` y `variant-manager.tsx`,
> ruta `/catalog/variants` (alta/edición, filtro por producto, estado y paginación).

- **Estado:** Aceptada
- **Fecha:** 2026-12-02
- **Fase:** FASE 4 (reapertura parcial, ADR 019)
- **Relacionado:** ADR 014 (inventario por movimientos), ADR 019 (orden de módulos)

## Contexto

El catálogo actual modela `Product` con SKU, precio y coste únicos. Una tienda de ropa necesita
vender el mismo producto en tallas y colores distintos, cada combinación con su propio SKU y,
opcionalmente, su propio precio. Sin variantes, cada talla tendría que ser un producto
independiente, lo que duplica descripciones, categorías y reportes.

El ADR 019 fija Variantes como primer módulo de la reapertura de FASE 4 por su dependencia
directa de Productos.

## Decisión

1. **Modelo `ProductVariant`** ligado a `Product` por `productId` con `onDelete: Cascade`:
   - `sku` único global (mismo formato que el SKU de producto).
   - `name` obligatorio (por ejemplo "Talla M, rojo").
   - `price` opcional (`Decimal(12,2)`); si es `null`, aplica el precio del producto.
   - `isActive` con valor por defecto `true`.
2. **Sin saldo propio.** Las variantes no tienen columna ni movimientos de stock: el inventario
   sigue derivándose de `InventoryMovement` por producto (ADR 014). Asignar stock por variante
   exigiría un cambio de modelo de inventario y tendrá su propio ADR cuando sea necesario.
3. **Permisos** `variants.read`, `variants.create` y `variants.update` (incluye activar y
   desactivar), añadidos al seed de permisos.
4. **API REST** en `/variants`: listado paginado con filtros `productId` e `isActive`, consulta
   por id, creación, actualización parcial y cambio de estado. Mismo patrón que `/products`:
   controller delgado, validación Zod, auditoría y DTOs de respuesta explícitos.
5. **Reglas:**
   - Crear una variante exige que el producto exista (404 si no).
   - El SKU duplicado devuelve 409.
   - Una variante inactiva no se elimina; se conserva para el histórico de movimientos futuros.

## Alternativas descartadas

- **Variantes como productos independientes con `parentId`:** complica el catálogo y no aporta
  nada frente a una tabla dedicada.
- **Atributos libres en JSON:** más flexible, pero impide validar talla/color y consultar por
  atributo con índices. Se puede añadir después sin romper el modelo actual si aparece la
  necesidad.
- **Stock por variante en este incremento:** cambia el modelo de inventario del ADR 014 y excede
  el alcance de un incremento verificable.

## Consecuencias

- El catálogo puede venderse por talla y color sin duplicar productos.
- Los reportes y el inventario siguen operando por producto hasta que exista un ADR de stock por
  variante.
- Migración `20261202232226_add_product_variants` con tabla, índices, unicidad de SKU y clave
  foránea en cascada.
- El contrato OpenAPI y `packages/api-client` incluyen los nuevos endpoints.
- Este incremento entrega solo backend y contrato. La UI de variantes en `apps/web` queda
  pendiente y se añadirá sin cambiar el modelo.

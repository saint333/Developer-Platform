# ADR 022: Módulo de Proveedores

- **Estado:** Aceptada
- **Fecha:** 2026-12-02
- **Fase:** FASE 4 (reapertura parcial, ADR 019)
- **Relacionado:** ADR 019 (orden de módulos), ADR 021 (clientes)

## Contexto

Compras necesita un maestro de proveedores para registrar a quién se compra y con qué datos de
contacto. El ADR 019 lo fija como tercer incremento, después de Clientes y antes de Compras.
Clientes y proveedores comparten la mayoría de campos, pero son contrapartes distintas del
negocio y evolucionan por separado.

## Decisión

1. **Modelo `Supplier`**: `id`, `code` único (normalizado a mayúsculas), `name`, `taxId?`,
   `contactName?` (persona de contacto), `email?`, `phone?`, `address?`, `isActive` y timestamps.
2. **`taxId` no es único**, igual que en clientes: se indexa para búsqueda, pero el
   identificador del registro es `code`.
3. **Permisos** `suppliers.read`, `suppliers.create` y `suppliers.update` (incluye estado).
4. **API REST** en `/suppliers` con el mismo contrato que `/customers`: listado paginado con
   búsqueda por nombre, código o documento y filtro `isActive`; consulta por id; alta; edición
   parcial; cambio de estado.
5. **Reglas:** `code` duplicado devuelve 409; sin borrado físico; `email` validado por formato;
   auditoría `supplier.created/updated/activated/deactivated`.

## Alternativas descartadas

- **Tabla única de terceros (clientes + proveedores):** unificaría campos, pero mezcla dos
  ciclos de vida y dos permisos distintos. Se puede revisar si aparecen más tipos de tercero.
- **Módulo `partners` genérico:** abstracción prematura para dos entidades que aún no comparten
  comportamiento.

## Consecuencias

- Compras podrá referenciar `supplierId` sin duplicar datos.
- Este incremento entrega backend y contrato; la UI en `apps/web` queda pendiente.
- Migración `20261202234021_add_suppliers` con tabla, unicidad de código e índices por nombre,
  estado y documento fiscal.

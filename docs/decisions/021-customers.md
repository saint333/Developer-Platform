# ADR 021: Módulo de Clientes

- **Estado:** Aceptada
- **Fecha:** 2026-12-02
- **Fase:** FASE 4 (reapertura parcial, ADR 019)
- **Relacionado:** ADR 019 (orden de módulos)

## Contexto

Ventas necesita identificar a quién se vende. Sin un módulo de clientes, cada venta tendría que
guardar datos personales sueltos, sin unicidad ni histórico. El ADR 019 fija Clientes como
segundo incremento, después de Variantes y antes de Proveedores.

## Decisión

1. **Modelo `Customer`**: `id`, `code` único (código interno normalizado a mayúsculas), `name`,
   `taxId?` (documento fiscal), `email?`, `phone?`, `address?`, `isActive` y timestamps.
2. **`taxId` no es único.** Se indexa para búsquedas, pero una misma persona puede figurar con
   variantes del documento o compartir documento en casos legítimos (autónomo y empresa). La
   unicidad del cliente la da `code`.
3. **Permisos** `customers.read`, `customers.create` y `customers.update` (incluye estado).
4. **API REST** en `/customers`: listado paginado con búsqueda por nombre, código o documento y
   filtro `isActive`; consulta por id; alta; edición parcial; cambio de estado. Controller
   delgado, Zod, auditoría y DTOs explícitos, igual que el resto del catálogo.
5. **Reglas:**
   - `code` duplicado devuelve 409.
   - No hay borrado físico: se desactiva y se conserva el histórico.
   - `email` se valida con formato; teléfono y dirección son texto libre acotado.

## Alternativas descartadas

- **Unicidad de `taxId`:** bloquea casos legítimos y obliga a decidir qué documento representa al
  cliente. Se puede añadir después una restricción parcial por organización si aparece la
  necesidad.
- **Clientes como usuarios:** son entidades distintas; un cliente no inicia sesión ni tiene rol.

## Consecuencias

- Ventas podrá referenciar `customerId` sin duplicar datos personales.
- Este incremento entrega backend y contrato. La UI de clientes en `apps/web` queda pendiente.
- Migración `20261202233346_add_customers` con tabla, unicidad de código e índices por nombre,
  estado y documento fiscal.

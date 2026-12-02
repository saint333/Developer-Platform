# ADR 015: Alcance de la FASE 4

- **Estado:** Aceptada
- **Fecha:** 2026-12-01
- **Fase:** FASE 4

## Contexto

El plan maestro (FASE 4) lista 11 módulos empresariales: Productos, Categorías, Variantes,
Clientes, Proveedores, Almacenes, Inventario, Movimientos, Compras, Ventas y Reportes. Construir
todos en una sola iteración, cada uno con esquema, migración, backend, frontend, permisos y
pruebas, excede lo que se puede verificar de forma fiable en un único incremento.

## Decisión

La FASE 4 se cierra con el siguiente alcance:

- **Productos** y **Categorías**: catálogo con backend, permisos (`products.*`, `categories.*`),
  validación y frontend (`apps/web/features/catalog/`).
- **Almacenes**: backend con permisos (`warehouses.*`), auditoría y frontend
  (`apps/web/features/inventory/warehouse-manager.tsx`).
- **Inventario y Movimientos**: los movimientos de entrada, salida y ajuste se registran en
  `inventory/` según ADR 014. El saldo se deriva de los movimientos; la pantalla de movimientos
  está en `apps/web/features/inventory/movement-form.tsx`. Las pruebas de integración contra
  PostgreSQL cubren el rechazo de saldo negativo y la idempotencia.

Quedan **fuera de la FASE 4** y se aplazan a una fase posterior, sin implementar nada de ellos:
Variantes, Clientes, Proveedores, Compras, Ventas y Reportes.

## Motivo

Limitar el alcance permite verificar cada módulo entregado (lint, typecheck, pruebas unitarias,
integración y build) en lugar de dejar varios módulos a medias. El diseño modular se valida con
Productos e Inventario, como pide el plan maestro.

## Consecuencias

- El plan maestro sigue listando los seis módulos aplazados; este ADR es la fuente de verdad sobre
  lo que la FASE 4 entrega.
- Clientes, Proveedores, Compras y Ventas dependerán del módulo de Inventario ya existente; su
  diseño se decidirá en su propia fase.
- No se crean tablas ni rutas para los módulos aplazados.

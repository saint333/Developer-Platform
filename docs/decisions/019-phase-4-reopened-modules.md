# ADR 019: Reapertura de los módulos aplazados de FASE 4

- **Estado:** Aceptada
- **Fecha:** 2026-12-02
- **Fase:** FASE 4 (reapertura parcial)

## Contexto

El ADR 015 cerró la FASE 4 con Productos, Categorías, Almacenes e Inventario, y aplazó Variantes,
Clientes, Proveedores, Compras, Ventas y Reportes. La FASE 7 necesita esos módulos para las
aplicaciones de validación (tienda de ropa y almacén de fábrica, ADR 018), por lo que se reabren.

Implementar los seis a la vez excede lo verificable en un único cambio, que es el motivo del
ADR 015.

## Decisión

Los módulos aplazados se implementan **de uno en uno**, cada uno como incremento propio con su
esquema, migración, backend, permisos, pruebas y, cuando aplique, frontend. Orden:

1. **Variantes** (depende de Productos).
2. Clientes.
3. Proveedores.
4. Compras (depende de Proveedores y Productos).
5. Ventas (depende de Clientes e Inventario).
6. Reportes (depende de los anteriores).

Cada incremento se verifica (lint, typecheck, pruebas unitarias, integración y build) y se
commitea antes de empezar el siguiente. Ningún incremento deja tablas o rutas a medias.

## Motivo

Un incremento por módulo mantiene la verificación fiable y respeta la dependencia entre módulos
(Compras y Ventas dependen del inventario ya existente y de los módulos que se implementen antes).

## Consecuencias

- El ADR 015 sigue siendo la referencia de lo entregado en FASE 4 hasta que cada módulo se cierre.
- El plan maestro sigue listando los seis módulos; este ADR fija el orden y el criterio de cierre.
- Cada módulo nuevo necesita su propio ADR de diseño antes de implementarse.

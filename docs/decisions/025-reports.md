# ADR 025: Módulo de Reportes

- **Estado:** Aceptada
- **Fecha:** 2026-12-02
- **Fase:** FASE 4 (reapertura parcial, ADR 019)
- **Relacionado:** ADR 019, ADR 023 (compras), ADR 024 (ventas)

## Contexto

Reportes cierra la reapertura de FASE 4 (ADR 019). Debe ofrecer cifras de negocio sin duplicar
datos ni saltarse la regla de que un módulo no lee tablas de otro. Los módulos de compras y
ventas ya derivan totales de sus líneas, e inventario deriva saldos de movimientos.

## Decisión

1. **Un único endpoint de solo lectura** `GET /reports/overview?from=&to=` con permiso
   `reports.read`. Devuelve el periodo aplicado, el resumen de ventas confirmadas, el de compras
   recibidas y el saldo vigente de inventario.
2. **Composición mediante servicios públicos.** `ReportsService` llama a
   `SalesService.summary`, `PurchasesService.summary` e `InventoryService.summary`; no consulta
   tablas de otros módulos ni mantiene agregados propios. Cada módulo expone el resumen que sus
   datos pueden calcular.
3. **Cálculo derivado en el momento.** No hay tablas de reportes ni procesos de consolidación:
   los importes se calculan sumando las líneas de los documentos del periodo
   (`sale_lines.quantity × unit_price` para ventas confirmadas; `purchase_lines.quantity ×
   unit_cost` para compras recibidas). El stock suma el saldo vigente por producto y almacén.
4. **Periodo:** `from` y `to` opcionales, en ISO. Sin horas, `from` empieza el día y `to` lo
   termina. Por defecto, últimos 30 días. `from` posterior a `to` devuelve 400.
5. **Importes como cadena decimal** (`toFixed(2)`) para no perder precisión en JSON, igual que en
   compras y ventas.
6. **Fuera de alcance:** exportación CSV/Excel, series temporales, comparativas y reportes por
   producto o cliente. Se añadirán como endpoints nuevos cuando exista la UI que los consuma.

## Alternativas descartadas

- **Vistas materializadas o tablas de agregados:** requieren procesos de refresco y no hay aún
  volumen que lo justifique.
- **SQL directo sobre tablas de ventas, compras e inventario desde Reportes:** rompe el
  aislamiento modular de AGENTS §4.
- **Un endpoint por módulo de origen ya existente:** duplicaría filtros y permisos; el resumen
  agregado responde a la pregunta de negocio con una sola llamada.

## Consecuencias

- El coste del resumen crece con las líneas del periodo; si el volumen lo exige se añadirá
  paginación o consolidación mediante un ADR nuevo.
- Al derivar el saldo de todos los movimientos, el resumen de stock usa `InventoryService` sin
  duplicar la lógica de signos.
- Sin migración: no se crean tablas.

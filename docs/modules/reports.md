# Reportes (FASE 4, reapertura ADR 019)

Resumen de solo lectura sobre ventas, compras e inventario. Decisiones en
[ADR 025](../decisions/025-reports.md); origen de los datos en [sales](sales.md),
[purchases](purchases.md) e [inventory](inventory.md).

## Endpoint

| Método | Ruta | Permiso |
|---|---|---|
| `GET` | `/reports/overview?from=&to=` | `reports.read` |

- `from` y `to` son opcionales (ISO 8601). Sin horas, `from` empieza el día y `to` lo termina;
  por defecto se usan los últimos 30 días.
- `from` posterior a `to` devuelve 400.

## Respuesta

```json
{
  "period": { "from": "2026-11-02T00:00:00.000Z", "to": "2026-12-02T23:59:59.999Z" },
  "sales": { "count": 12, "units": 34, "revenue": "4250.00" },
  "purchases": { "count": 3, "units": 120, "cost": "1890.00" },
  "stock": { "totalUnits": 210, "productCount": 18, "warehouseCount": 2 }
}
```

- `sales`: ventas `CONFIRMED` con `confirmedAt` en el periodo.
- `purchases`: compras `RECEIVED` con `receivedAt` en el periodo.
- `stock`: saldo vigente (suma de movimientos distintos de cero) en todos los almacenes.
- Los importes son cadenas con dos decimales para no perder precisión.

## Reglas

- Solo lectura: no escribe datos ni genera movimientos.
- Compone los resúmenes con los servicios públicos de cada módulo; no lee tablas ajenas ni
  mantiene tablas propias.
- Cálculo en el momento: no hay vistas materializadas ni procesos de consolidación.

## Fuera de alcance

- Exportación CSV/Excel, series temporales, comparativas y desglose por producto o cliente.
- UI de reportes en `apps/web`.

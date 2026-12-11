# 042 — Defensa multi-tenant: contexto obligatorio hoy, RLS evaluado

## Contexto

Cada servicio de negocio recibe `organizationId` del contexto autenticado (`X-Organization-Id`
validado contra la membresía) y filtra todas las consultas. Es una defensa correcta pero depende de
que cada desarrollador la mantenga. AUD-013 pedía evaluar defensa en profundidad.

## Opciones evaluadas

- **A. RLS de PostgreSQL.** Requiere `SET LOCAL app.organization_id` por transacción, un rol sin
  `BYPASSRLS` distinto del propietario y `FORCE ROW LEVEL SECURITY`. Prisma con `@prisma/adapter-pg`
  usa un pool: las consultas fuera de `$transaction` no comparten contexto, y las operaciones
  administrativas, seeds y migraciones necesitan un camino explícito. Implementarlo a medias daría
  una falsa sensación de aislamiento.
- **B. Contexto obligatorio en servicios y repositorios.** Es el estado actual: todos los métodos
  de negocio reciben `organizationId` como primer parámetro y los listados filtran por él.
- **C. Combinación.** B ahora y RLS cuando exista un rol de aplicación separado y todas las
  consultas pasen por transacciones con contexto.

## Decisión

Se mantiene **B** y se pospone RLS. No se declara aislamiento completo por RLS porque no se ha
implementado ni probado. Se refuerza B con pruebas negativas:

- archivos: aislamiento por organización y propietario, 404 cruzado, integridad referencial;
- E2E de negocio: dos organizaciones, producto de A invisible en B, `GET` cruzado 404, reportes y
  stock separados, usuario miembro solo de B rechazado con 403 al usar A;
- los servicios declaran `organizationId` obligatorio en su firma pública.

## Consecuencias y trabajo pendiente

- Un servicio nuevo que olvide el filtro sigue siendo posible; un test de contrato por módulo y una
  revisión de código lo mitigan, no lo eliminan.
- Para cerrar AUD-013 sin reservas hace falta: rol `app_runtime` sin `BYPASSRLS`, políticas por
  tabla, middleware que abra transacción con `SET LOCAL`, y pruebas negativas por módulo. Requiere
  un ADR propio y una migración con ventana de mantenimiento.
- El rendimiento de los filtros actuales está medido (ver auditoría de cierre): búsqueda ILIKE sobre
  20 000 productos en 17 ms sin índice trigram y 2,5 ms con él.

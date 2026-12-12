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

## Addendum (2026-12-12) — re-evaluación, sin cambio de decisión

Se revisó RLS de nuevo como parte de la remediación de producción y se mantiene la decisión de no
implementarla todavía. Motivos concretos encontrados en el código actual:

1. **El contexto no puede ser de sesión.** `PrismaService` usa `@prisma/adapter-pg` sobre un pool: una
   conexión atiende peticiones de usuarios distintos. `SET app.organization_id` a nivel de sesión se
   filtraría entre peticiones; haría falta `SET LOCAL` dentro de una transacción explícita.
2. **Casi ninguna lectura usa transacción.** Los listados ejecutan `$transaction([findMany, count])` o
   consultas sueltas. Activar RLS sin envolver cada lectura en una transacción con contexto haría
   fallar las lecturas legítimas, no las ilegítimas.
3. **Roles de base separados.** Sin un rol de runtime sin `BYPASSRLS` distinto del propietario de las
   tablas y un usuario de migraciones aparte, `ENABLE ROW LEVEL SECURITY` no protege nada: el
   propietario omite las políticas. Eso exige cambios en `docker-compose`, en el arranque de la API,
   en el seed, en las migraciones y en las aplicaciones generadas.
4. **Alcance del generador.** El cambio tendría que llegar a `tooling/module-catalog` y a las
   migraciones filtradas por composición, más un camino explícito para seeds y operaciones
   administrativas (`organizations.admin`).

Una implementación parcial (políticas sin `FORCE ROW LEVEL SECURITY`, o `SET` de sesión) daría una
falsa sensación de aislamiento y rompería lecturas válidas. Por eso AUD-013 sigue **abierto**: se
mantiene la defensa por contexto y pruebas negativas, y el dictamen de producción sigue siendo no
aprobado por este motivo. El diseño completo exige un ADR propio, una migración con ventana de
mantenimiento y pruebas de aislamiento por módulo ejecutadas contra PostgreSQL real.

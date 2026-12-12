# Certificación independiente — AUD-013 y evidencia pendiente

- **Fecha:** 2026-12-12
- **Objeto:** comprobar si la evidencia declarada es real y si AUD-013 quedó resuelto.
- **Método:** revisión del repositorio y de los artefactos de ejecución, más repetición de controles.
  No se aceptó como evidencia ninguna frase de los informes de ejecución.

## 1. Verificaciones propias

| Afirmación del informe | Verificación | Veredicto |
|---|---|---|
| «Integración verde: 77/77» | Ejecutada con PostgreSQL 17 real; el exit code fue 0 y Jest informó 12 suites/77 pruebas | **Confirmado** |
| «La carrera de refresh conserva el sucesor» | La prueba existe en `session.service.integration.spec.ts` y pasa contra base real | **Confirmado** |
| «Auditoría de roles atómica» | Las 5 pruebas de fallo con `AuditService` roto pasan contra base real | **Confirmado** |
| «Drift sin diferencias» | `check:prisma-drift` verde, incluida la prueba negativa | **Confirmado** |
| «E2E 7/7» | Ejecutado con API y PostgreSQL reales y Chromium; 7 passed | **Confirmado**, con la salvedad 1 del §3 |
| «Las apps generadas reciben las correcciones» | `grep` sobre los proyectos generados reales | **Confirmado** |
| «App `core,products` verificada» | Script completo, exit 0 | **Confirmado** |
| «App `comercio` verificada» | Script completo, exit 0 | **Confirmado** |
| «RLS no está implementado» | No hay políticas ni migración de RLS en el repositorio | **Confirmado**: AUD-013 sigue abierto |

Controles repetidos en esta revisión: `pnpm run lint`, `typecheck`, `test`, `build`, `test:scripts`,
`check:esm`, `openapi:check` (todos en verde antes de esta sesión) y, con base real, integración,
drift, E2E y dos generaciones completas.

## 2. Hallazgos

### CRÍTICO

1. **AUD-013 sigue sin protección obligatoria.** Un servicio que omita `organizationId` lee datos de
   otra organización. El experimento con RLS demuestra que la solución funciona, pero **no está
   activada**: no hay políticas en las migraciones, ni rol de runtime separado, ni contexto por
   transacción en los servicios. Dictamen: **NO RESUELTO**, sin protección parcial.

### ALTO

2. **Token npm sin revocación confirmada.** No verificable desde el repositorio; el procedimiento está
   documentado en `docs/development/operations.md` y el hallazgo permanece abierto.
3. **Sin despliegue real.** No hay TLS, secretos productivos, backups programados ni alertas
   probadas con notificación real. La preparación operativa está escrita, no operada.

### MEDIO

4. **El experimento de RLS cubre 2 tablas.** Valida el mecanismo, no la cobertura. La clasificación de
   tablas y las políticas por módulo siguen pendientes.
5. **El E2E necesita el límite de login ampliado** para repetirse varias veces por hora en el mismo
   entorno. Es un efecto de la configuración de prueba, no un defecto del producto; conviene fijar
   `LOGIN_THROTTLE_LIMIT` en el entorno de E2E de forma explícita para que el resultado sea
   reproducible.
6. **Ciclo de vida desde npm** sigue dependiendo del repositorio (`diff`/`upgrade`), y los paquetes de
   runtime siguen en GitHub Packages (ADR 045, propuesto).

### BAJO

7. `apps/web/next-env.d.ts` cambia al arrancar `next dev` (rutas `.next/dev/...`). Se restauró; conviene
   ignorarlo o fijarlo para evitar ruido en el árbol.
8. La integración deja datos en la base de prueba (organizaciones de los tests). No afecta al
   producto, pero impide reutilizar esa base para una demostración limpia.

## 3. Salvedades registradas

1. El primer E2E falló 4 de 7 pruebas por `429` del límite de login (5 intentos/IP/15 min) agotado por
   ejecuciones previas. Se reinició la API de prueba con `LOGIN_THROTTLE_LIMIT=200` y pasó 7/7. El
   valor por defecto no se modificó en el repositorio.
2. El experimento de RLS usó el superusuario para crear datos y el rol `app_runtime` para consultar.
   Es la separación correcta, pero **no** se probó un propietario no superusuario con `FORCE RLS`
   (aunque `FORCE` estaba activo y el propietario no tenía `BYPASSRLS` en ese esquema).
3. La base de prueba se eliminó al terminar. Los controles son reproducibles con un contenedor
   `postgres:17-alpine` en un puerto libre y las variables `*_DATABASE_URL`.

## 4. Respuesta a las condiciones de aceptación de AUD-013

| Condición | Cumple |
|---|---|
| Protección obligatoria existente | **No** |
| Consultas sin contexto fallan de forma segura | Solo en el experimento, no en el producto |
| Un servicio que omite `organizationId` no lee datos ajenos | **No** |
| Escrituras cruzadas bloqueadas | Solo en el experimento |
| Sin contaminación entre conexiones del pool | **Sí, demostrado** (mecanismo) |
| Operaciones concurrentes aisladas | **Sí, demostrado** (mecanismo) |
| Procesos internos con contexto explícito | **No implementado** |
| Modo `single` sigue funcionando | **No probado con RLS** |
| Aplicaciones generadas con la misma protección | **No** |
| Pruebas de PostgreSQL real ejecutadas | **Sí** para el mecanismo; no para el producto |
| Auditoría sin rutas de bypass no justificadas | No aplica: no hay RLS activa |

## 5. Dictamen

- **AUD-013: NO RESUELTO.** La evidencia de viabilidad es sólida, pero la protección no existe en el
  código; activarla a medias está prohibido por la política de aprobación.
- **Evidencia pendiente de la remediación anterior: CERRADA.** Integración, drift, E2E y dos
  composiciones generadas se ejecutaron contra PostgreSQL real y están en verde.
- **Preparación para producción: NO APROBADA.** Por AUD-013, por el token npm pendiente y por la
  ausencia de despliegue, TLS, backups automáticos y monitorización probada.

Lo que cambia respecto del informe anterior: el bloqueo de AUD-013 deja de ser «no se puede
verificar» y pasa a ser «está verificado que funciona y falta implementarlo». Es una diferencia de
riesgo real, pero no convierte el sistema en aprobado.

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

---

# Adenda 2026-12-13 — RLS implementado: segunda pasada independiente

Esta adenda revisa el trabajo de ADR 046 y **sustituye** el dictamen de AUD-013 de la sección 5.
La firma el mismo agente que implementó el cambio, en una pasada separada y adversarial sobre el
código y la base de datos: **no** es una auditoría externa de un tercero.

## 6. Qué se ha comprobado releyendo el código

- El contexto **no** procede de la petición: `TenantContextInterceptor` lo toma de `request.user`,
  que sale del JWT validado y de la membresía. No se acepta `organizationId` del cuerpo ni de una
  cabecera sin validar.
- `applyTenantContext` usa `set_config(..., true)` (local a la transacción). Una conexión devuelta al
  pool no arrastra contexto; la prueba 12 de la suite RLS lo demuestra con dos contextos
  consecutivos sobre el mismo pool.
- El facade enruta **todos** los modelos a la transacción abierta. Revisadas las 121 llamadas
  `this.prisma.*` de los servicios: todas corren dentro de una unidad de trabajo (interceptor,
  `run` o `runSerializable`). Las excepciones son las cuatro tablas globales de identidad
  (`users`, `sessions`, `organizations`, `permissions`), sin RLS y justificadas en ADR 046.
- `$transaction` sobreescrito no anida: dentro de una unidad devuelve el cliente abierto. Evita el
  fallo clásico de dos transacciones independientes donde la segunda pierde el contexto.
- `runSerializable` abre conexión propia con el contexto heredado. Riesgo de pool documentado y no
  resuelto.
- La migración activa `ENABLE` **y** `FORCE ROW LEVEL SECURITY` en las 18 tablas; sin `FORCE` el
  propietario las omitiría.
- Las claves foráneas compuestas impiden hijos de una organización con padre de otra sin depender de
  la aplicación.
- `REQUIRE_RLS` hace fallar el arranque si falta una política; en desarrollo solo avisa, por diseño.

## 7. Comprobaciones adversariales nuevas (ejecutadas el 2026-12-13)

| Ataque | Comando | Resultado |
|---|---|---|
| Leer productos sin contexto | `SELECT count(*) FROM products` con `app_runtime` | **0 filas** |
| Desactivar RLS desde el rol de runtime | `ALTER TABLE products DISABLE ROW LEVEL SECURITY` | **ERROR: must be owner of table products** |
| Cambiar a una organización sin datos por SQL | `SET app.organization_id='…0002'` | 0 filas |
| Cambiar a la organización con datos | `SET app.organization_id='…0001'` | 1 fila |

La última fila es la **limitación real** de RLS: quien tenga la credencial de runtime y acceso SQL
directo puede fijar el contexto que quiera. RLS protege frente a errores del código de la aplicación
(un servicio que olvide filtrar), **no** frente a la pérdida de la credencial de base de datos. Ese
riesgo se reduce con red privada y rotación de credenciales; no lo cierra esta entrega.

## 8. Comprobaciones repetidas por el auditor

- `pnpm run test:integration` → 13 suites, 94 pruebas en verde (incluye las 17 de RLS).
- `pnpm run test` → 25 suites, 169 pruebas en verde.
- `pnpm run lint` y `pnpm run typecheck` → verdes.
- `pnpm run db:check-rls` → 22 modelos, 18 tablas con RLS y FORCE.
- `pnpm run db:check-drift` → «No difference detected».
- API con `REQUIRE_RLS=true` en modo `multi` y `single`: login, listado, inventario (10 unidades) y
  venta de 3 unidades con stock resultante 7.

Todas coinciden con lo informado. No se ha detectado una afirmación sin evidencia en los documentos
revisados.

## 9. Hallazgos de esta pasada

| ID | Severidad | Hallazgo | Estado |
|---|---|---|---|
| AUD013-01 | Alta | Las aplicaciones generadas no reciben la migración RLS, los scripts de roles ni las variables nuevas | **Cerrado** el 2026-12-13: verificado con una app `core,products` real (ver §10) |
| AUD013-02 | Media | El job `rls-isolation` de CI está escrito y revisado, pero no ejecutado en GitHub Actions | **Abierto** (requiere push) |
| AUD013-03 | Media | Los flujos Serializable abren una segunda conexión por petición; sin medición de pool | **Abierto** |
| AUD013-04 | Media | No hay E2E por UI en modo RLS | **Abierto** |
| AUD013-05 | Baja | La credencial de runtime permite fijar el contexto por SQL directo | Aceptado y documentado |
| AUD013-06 | Baja | La clasificación de modelos vive en el script de cobertura; un modelo nuevo sin clasificar lo detiene, pero solo al ejecutarlo | Aceptado (falla en CI) |
| AUD013-07 | Media | `typecheck` de `apps/web` falla en un proyecto recién generado por deriva de `react-hook-form` (7.93.0 frente a 7.92.0 del lockfile) | **Abierto**, ajeno a RLS |

## 10. Cierre de AUD013-01 (tercera pasada, 2026-12-13)

Se generó una app real con `--modules=core,products`, se instaló y se ejecutó el ciclo completo:
21 migraciones aplicadas en PostgreSQL 17 (17 de la plataforma + `20261213090000_rls_context` y
cuatro `20261213090001_rls_<módulo>`), `db:roles` con 7/7 tablas protegidas, `db:check-rls` con 13
modelos y 9 tablas con RLS y FORCE, seed correcto, typecheck y build del API, 84 pruebas del API y
la API arrancada con `REQUIRE_RLS=true`.

Comprobaciones adversariales en la base del propio proyecto, con `app_runtime`:

| Ataque | Resultado |
|---|---|
| `SELECT count(*) FROM products` sin contexto | **0 filas** |
| `SET app.organization_id` de la organización A | 1 fila |
| `SET app.organization_id` de la organización B | 0 filas |
| `INSERT` de una categoría de B con contexto A | **ERROR: row-level security policy** |

Hallazgo nuevo, ajeno a RLS: el `typecheck` de `apps/web` del proyecto generado falla por
`react-hook-form` 7.93.0 (rango `^7.92.0`), que cambia los genéricos de `useForm`. Se registra como
AUD013-07 y **no** se ha corregido en esta entrega.

## 11. Dictamen actualizado

- **RLS en la plataforma: APROBADO.** Coherente con ADR 046, con evidencia de PostgreSQL 17 real, rol
  de runtime sin privilegios y 17 pruebas de aislamiento que cubren lecturas, escrituras cruzadas,
  pool, concurrencia, rollback y privilegios.
- **AUD-013: PARCIALMENTE RESUELTO.** La plataforma y las aplicaciones generadas con esta versión
  aplican RLS; AUD013-01 queda cerrado con evidencia. Sigue abierto AUD013-02 (el job de CI no se ha
  ejecutado en remoto, requiere push) y faltan E2E por UI y la composición `comercio`.
- **Preparación para producción: NO APROBADA.** Sin cambios frente a la sección 5 de este documento.

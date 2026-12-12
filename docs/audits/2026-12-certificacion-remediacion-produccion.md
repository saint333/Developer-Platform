# Certificación de la remediación de producción — Auditoría independiente

- **Fecha:** 2026-12-12
- **Alcance:** diff sin commit sobre `main` (`021c09a`) en la rama
  `fix/production-readiness-remediation`.
- **Método:** revisión línea a línea del diff y de su código vecino, más ejecución propia de los
  controles disponibles. No se aceptó como evidencia ninguna afirmación del informe de ejecución sin
  comprobarla en el repositorio.

## 1. Qué se revisó

| Elemento | Comprobación | Resultado |
|---|---|---|
| `session.service.ts` | Camino de carrera, transacción, tipo de cliente | Correcto |
| `session.service.spec.ts` | Que la prueba falle si vuelve el comportamiento anterior | Sí: una sola llamada a `updateMany` |
| `session.service.integration.spec.ts` | Escenario de carrera con sucesor utilizable | Escrito; no ejecutado (sin base) |
| `roles.service.ts` | Cinco mutaciones con `$transaction` + `audit.record(…, tx)` | Correcto |
| `roles.service.spec.ts` | Mock de `$transaction` que invoca el callback | Correcto |
| `roles.integration.spec.ts` | Rollback por auditoría fallida en las cinco operaciones | Escrito; no ejecutado |
| `permissions.service.ts` | Alta y auditoría atómicas | Correcto |
| `apps/web/features/auth/api.ts` | Reintento acotado, sin fuga de tokens | Correcto |
| `apps/web/features/auth/api.test.ts` | Reintento y cookies | Ejecutado, verde |
| `README.md`, `AGENTS.md`, `commands.md`, `operations.md` | Coherencia con el código real | Coherentes |
| ADR 042 (addendum), 044, 045 | Que no declaren como resuelto lo que no lo está | Sin afirmaciones falsas |
| Migraciones | Que no haya cambios de esquema | Ninguna migración |
| Secretos | Que el diff no introduzca credenciales | Ninguna |

## 2. Comprobaciones propias

| Control | Resultado |
|---|---|
| `pnpm run lint` | Verde (11 tareas) |
| `pnpm run typecheck` | Verde (11 tareas) |
| `pnpm run test` | Verde (API 25 suites/168 pruebas; web 10 archivos/23 pruebas) |
| `pnpm run build` | Verde (7 tareas) |
| `pnpm run test:scripts` | Verde (4 pruebas) |
| `pnpm run check:esm` | Verde (`ui`, `layouts`, `api-client`) |
| `pnpm run openapi:check` | Verde, sin diferencias de contenido |
| `pnpm run check:prisma-drift` | **Falla**: `SHADOW_DATABASE_URL` obligatoria; no hay PostgreSQL |
| `pnpm --filter @saint333/api run test:integration` | **Falla por precondición**: `TEST_DATABASE_URL es obligatoria...` (la suite no se omite en silencio) |
| `pnpm run test:e2e` | No ejecutado: requiere API, PostgreSQL y navegador |
| `bash scripts/verify-generated-app.sh` | No ejecutado: requiere Docker |
| `docker ps` | Falla: el motor de Docker no responde |

## 3. Hallazgos del auditor

### 3.1 Confirmados como corregidos (con verificación en código)

1. **Carrera de refresh.** El camino `claimed.count !== 1` ya no llama a `revokeFamily`. El caso de
   reutilización (token revocado al leerlo) conserva la revocación de familia, así que la detección
   no se desactivó. La reclamación y la emisión comparten transacción. La prueba unitaria falla si se
   reintroduce la revocación de familia (verifica una sola llamada a `updateMany`).
2. **Auditoría transaccional.** Las cinco mutaciones de roles y el alta de permisos ejecutan
   validación + mutación + `audit.record(entry, tx)` en la misma transacción. `setPermissions` ya no
   usa la forma en array, que no permitía incluir la auditoría.
3. **Cliente web.** Un solo reintento con espera fija; el access token sigue solo en memoria y el
   refresh en cookie `HttpOnly`. No se introdujo estado compartido entre pestañas.

### 3.2 Observaciones que no bloquean pero deben conocerse

- El reintento del cliente consume hasta dos peticiones de refresh en una carrera. Es intencional y
  está acotado; no es un bucle.
- `setPermissions` devuelve el rol con `findFirstOrThrow` dentro de la transacción. Si el rol se
  borrase entre la validación y la lectura, el error sería de Prisma (500) y no 404. La ventana exige
  un borrado concurrente del rol, que los endpoints actuales no ofrecen; se acepta.
- La transacción de `rotate` toma un bloqueo de fila durante su ejecución. Es corta (una escritura y
  una creación), pero un `pool` muy ajustado con muchas renovaciones simultáneas podría notar
  contención. No hay medición de carga en este entorno.

### 3.3 Pendientes que impiden aprobar producción

1. **AUD-013 — aislamiento en base de datos: abierto.** No hay RLS ni mecanismo obligatorio
   equivalente. Un servicio nuevo que omita `organizationId` sigue pudiendo leer datos de otra
   organización. Es un requisito explícito del encargo y no se resolvió (ni se simuló). El addendum
   del ADR 042 documenta los motivos técnicos y lo que exige cerrarlo.
2. **AUD-009/015/020 y bloque 8 — sin evidencia nueva.** No se generaron ni probaron aplicaciones
   generadas, ni se ejecutó el E2E de negocio, ni mediciones de carga. Los cambios de `apps/api` y
   `apps/web` son los archivos que el generador copia según los manifiestos, así que **deberían**
   llegar a las apps generadas, pero **no está verificado** en esta sesión.
3. **Credenciales.** La revocación del `NPM_TOKEN` expuesto no está confirmada. Solo el propietario
   puede hacerlo en npm; queda procedimiento documentado y el hallazgo abierto.
4. **Distribución.** Los paquetes de runtime siguen en GitHub Packages; un tercero no puede instalar
   una aplicación generada sin acceso (ADR 045 propuesto, sin implementar).
5. **Operación real.** Sin despliegue, TLS, secretos productivos, backups programados ni alertas
   probadas con notificación real.

## 4. Dictamen

**NO APROBADA PARA PRODUCCIÓN.**

Motivos, en el orden que fija la propia política de aprobación:

- Sigue siendo posible el acceso entre organizaciones por un servicio que omita el filtro: no existe
  protección obligatoria en base de datos (AUD-013).
- No hay evidencia ejecutada en este entorno de los escenarios de concurrencia y de atomicidad contra
  PostgreSQL real, ni de las aplicaciones generadas. La evidencia disponible es unitaria y de
  compilación.
- Un secreto de publicación expuesto sigue sin revocación confirmada.
- No hay despliegue ni monitorización operativa verificada.

**Lo que sí está cerrado y verificado:** la carrera de refresh tokens deja de destruir la sesión
legítima sin desactivar la detección de reutilización (ADR 044, pruebas unitarias y de cliente en
verde); las mutaciones de roles y permisos ya no pueden confirmarse sin su auditoría dentro de la
misma transacción (pruebas unitarias en verde, integración escrita para CI); lint, typecheck, build,
`test:scripts`, `check:esm` y `openapi:check` en verde; documentación alineada con el código.

Para pasar a **APROBADA CON RESTRICCIONES** falta ejecutar en CI, con PostgreSQL 17, las suites de
integración (incluidas las nuevas), el job de aplicaciones generadas y el E2E. Para llegar a
**APROBADA PARA PRODUCCIÓN** falta, además, el aislamiento en base de datos, la revocación del token,
un despliegue real con TLS y monitorización, y la verificación de alertas y restauración en ese
entorno.

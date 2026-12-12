# Remediación integral de producción — Informe de ejecución

- **Fecha:** 2026-12-12
- **Repositorio:** `https://github.com/saint333/Developer-Platform`
- **HEAD inicial:** `021c09aaeb5987947f16808925674d8c9e9d4e42` en `main` (árbol limpio, sin cambios
  locales; coincide con `git ls-remote origin refs/heads/main` y con CI verde, run `48912439039`).
- **Rama de trabajo:** `fix/production-readiness-remediation` (local, sin push, sin commits).
- **Cambios:** sin commit. Ver `git status` al final del informe.

## 1. Diagnóstico

El alcance completo del encargo (bloques 1–9 del prompt maestro) no se puede recorrer en este
entorno: **no hay PostgreSQL ni Docker disponibles**, que son requisito de los bloques 1
(aislamiento en base de datos), 2 (concurrencia real), 3 (atomicidad de auditoría), 8
(aplicaciones generadas), 9 (recuperación) y 10 (matriz completa, E2E, carga).

Se priorizó, por tanto, lo que podía corregirse y verificarse **sin base de datos** y sin ejecutar
acciones de publicación:

| # | Hallazgo previo | Verificado en código | Corrección en esta sesión |
|---|---|---|---|
| 1 | Carrera de refresh tokens revoca la familia y destruye la sesión legítima | Sí (`session.service.ts`, `rotate`) | Sí |
| 2 | Mutaciones de roles y permisos auditan fuera de la transacción | Sí (`roles.service.ts` ×5, `permissions.service.ts`) | Sí |
| 3 | `README.md` describe fases cerradas como próximas | Sí | Sí |
| 4 | `AGENTS.md` con conteos y estado de multi-tenant desactualizados | Sí | Sí |
| 5 | `NPM_TOKEN` sin revocación confirmada | No verificable desde el repositorio | Procedimiento documentado; hallazgo abierto |
| 6 | Los paquetes de runtime no son instalables por terceros | Sí | Análisis y decisión propuesta en ADR 045 |
| 7 | RLS / aislamiento obligatorio en base de datos | Sí (no implementado) | Re-evaluado y aplazado con motivo; sin cambios de código |

## 2. Correcciones aplicadas

### 2.1 Concurrencia de refresh tokens (ADR 044)

**Causa raíz.** `rotate()` usaba un único camino de error para dos escenarios distintos: token ya
revocado al leerlo (reutilización maliciosa) y token activo que otra petición rotó durante la
petición (carrera legítima entre pestañas). En el segundo caso, `revokeFamily()` revocaba también el
sucesor recién emitido por la petición ganadora, y el cliente perdía la sesión. Además, la
reclamación del token y la emisión del sucesor eran operaciones independientes: un fallo entre
ambas dejaba el token consumido sin reemplazo.

**Cambio.**

- La recolección y la emisión van en `prisma.$transaction`: si falla la creación del sucesor, el
  token no queda consumido.
- Si la revocación condicionada no gana, la petición responde `401` **sin** revocar la familia. El
  caso de token ya revocado al leerlo sigue revocando la familia como antes.
- `issue()` acepta un `Prisma.TransactionClient` opcional.
- `refreshSession()` en `apps/web/features/auth/api.ts` reintenta **una vez** a los 250 ms, de modo
  que la petición perdedora usa la cookie nueva que escribió la pestaña ganadora. Sin `localStorage`,
  sin tokens en JS y sin ampliar la ventana de validez en el servidor.

**Compatibilidad.** No cambia el contrato HTTP, ni las cookies, ni la forma de los tokens. Los
clientes existentes siguen funcionando; el reintento es una mejora del cliente web oficial.

### 2.2 Auditoría transaccional de roles y permisos (AUD-022)

**Causa raíz.** Las cinco mutaciones de roles (`create`, `update`, `setPermissions`, `assignToUser`,
`removeFromUser`) y el alta de permisos ejecutaban la mutación y después `audit.record()` en una
operación aparte. Si la auditoría fallaba, la mutación quedaba confirmada y la API devolvía error.

**Cambio.** Cada operación abre una transacción interactiva, repite dentro de ella las validaciones
que deben ser consistentes con la escritura (ámbito de organización, rol de sistema, nombre
disponible, permisos del actor, membresía activa), ejecuta la mutación y llama a
`audit.record(entry, tx)`. `setPermissions` deja de usar la forma en array de `$transaction` (que no
admite la auditoría dentro) y devuelve el rol leído con el mismo cliente transaccional.

No se alteraron las restricciones de plataforma (`is_system`, `organizations.admin`) ni los
permisos requeridos.

### 2.3 Documentación (Bloque 6)

- `README.md`: cabecera de estado real (FASE 1–7 cerradas, dictamen vigente), requisitos para
  instalar una aplicación generada desde GitHub Packages, «Qué está implementado» y
  «Limitaciones abiertas». Se eliminó la sección «Próximo paso», que anunciaba la FASE 4 como
  trabajo pendiente y el multi-tenant como decisión futura.
- `AGENTS.md`: párrafo de remediación, fila de la tabla §17 sobre multi-tenant, sección 9 (multiempresa
  con `TENANCY_MODE` y ADR 042) y conteo de Playwright sin cifras desactualizadas.
- `docs/development/commands.md`: conteos reales (168 pruebas unitarias de API en 25 suites, 23 en
  web en 10 archivos, 12 suites de integración).
- `docs/development/operations.md`: procedimiento de revocación y verificación del token de npm.
- `docs/decisions/042-defensa-multi-tenant.md`: addendum con la re-evaluación de RLS.
- Nuevos: ADR 044 (política de carrera de refresh) y ADR 045 (distribución de los paquetes de
  runtime, estado *Propuesto*).

## 3. Archivos afectados

| Archivo | Tipo |
|---|---|
| `apps/api/src/modules/auth/application/session.service.ts` | corrección |
| `apps/api/src/modules/auth/application/session.service.spec.ts` | pruebas |
| `apps/api/src/modules/auth/application/session.service.integration.spec.ts` | pruebas |
| `apps/api/src/modules/roles/roles.service.ts` | corrección |
| `apps/api/src/modules/roles/roles.service.spec.ts` | pruebas |
| `apps/api/src/modules/roles/roles.integration.spec.ts` | pruebas |
| `apps/api/src/modules/permissions/permissions.service.ts` | corrección |
| `apps/web/features/auth/api.ts` | corrección |
| `apps/web/features/auth/api.test.ts` | pruebas (nuevo) |
| `README.md`, `AGENTS.md`, `docs/development/commands.md`, `docs/development/operations.md`, `docs/decisions/042-defensa-multi-tenant.md` | documentación |
| `docs/decisions/044-carrera-refresh-tokens.md`, `docs/decisions/045-distribucion-paquetes-runtime.md` | ADR nuevos |

**Migraciones:** ninguna. Los cambios no alteran el esquema (`Session`, `Role`, `AuditLog` ya tenían
las columnas e índices necesarios).

## 4. Pruebas ejecutadas

| Comando | Resultado |
|---|---|
| `pnpm --filter @saint333/api run test` | **Verde**: 25 suites, 168 pruebas (antes 166) |
| `pnpm --filter @saint333/web run test` (`pnpm run test`) | **Verde**: 10 archivos, 23 pruebas (antes 9/20) |
| `pnpm run lint` | **Verde**: 11 tareas |
| `pnpm run typecheck` | **Verde**: 11 tareas |
| `pnpm run build` | **Verde**: 7 tareas (API y web compilan) |
| `pnpm run test:scripts` | **Verde**: 4 pruebas |
| `pnpm run check:esm` | **Verde**: `ui`, `layouts`, `api-client` (workspace) |
| `pnpm run openapi:check` | **Verde**: regenera sin diferencias de contenido |
| `pnpm run check:prisma-drift` | **No ejecutable**: exige `SHADOW_DATABASE_URL`; no hay PostgreSQL |
| `pnpm --filter @saint333/api run test:integration` | **No ejecutable**: `TEST_DATABASE_URL es obligatoria para la integración (base PostgreSQL dedicada)`; sin base, la suite aborta en vez de omitirse |
| `pnpm run test:e2e` | **No ejecutable**: requiere API + PostgreSQL + navegador |
| `bash scripts/verify-generated-app.sh` | **No ejecutable**: requiere Docker/PostgreSQL |
| `docker ps` | **Falla**: `failed to connect to the docker API ... dockerDesktopLinuxEngine` |

Nuevas pruebas añadidas (unitarias, ejecutadas):

- `session.service.spec.ts`: la petición que pierde la carrera responde 401, **no** llama a
  `updateMany` por segunda vez (no revoca la familia) y no emite token; reclamación y emisión van en
  una transacción.
- `roles.service.spec.ts`: las mutaciones usan `$transaction` con callback y auditan con ese cliente.
- `apps/web/features/auth/api.test.ts`: sin cookie CSRF no hay llamada; tras un 401 reintenta una vez
  y usa la cookie nueva; si el reintento falla devuelve `null`.

Nuevas pruebas de integración (escritas, **no ejecutadas aquí**; las ejecuta CI con PostgreSQL 17):

- `session.service.integration.spec.ts`: tras una carrera, el sucesor de la petición ganadora sigue
  siendo utilizable.
- `roles.integration.spec.ts`: con un `AuditService` que falla, el alta no deja rol, la edición
  restaura el contenido anterior, `setPermissions` conserva los permisos previos, la asignación no
  deja `UserRole` y la retirada la mantiene; con auditoría correcta hay exactamente un evento.

## 5. Limitaciones y riesgos abiertos

1. **Aislamiento en base de datos (AUD-013): abierto.** Sin RLS, un servicio que omita
   `organizationId` no lo bloquea PostgreSQL. El addendum del ADR 042 detalla por qué no se activó
   una protección parcial (pool compartido, lecturas sin transacción, roles de base sin separar,
   alcance en el generador).
2. **Evidencia de concurrencia real:** sin PostgreSQL no se ejecutó la suite de integración. Las
   pruebas existen y están en CI, pero en esta sesión solo hay verificación unitaria del camino.
   Mismo límite para las pruebas de atomicidad de auditoría contra base real.
3. **`NPM_TOKEN`:** la revocación solo puede hacerla el propietario en npm. Se documentó el
   procedimiento en `docs/development/operations.md` y el hallazgo queda **abierto**.
4. **Distribución:** los paquetes de runtime siguen en GitHub Packages (ADR 045, propuesto). No se
   publicó ningún paquete ni se cambió ningún registro.
5. **Ciclo de vida desde npm:** `diff`/`upgrade` siguen dependiendo de las etiquetas del repositorio.
6. **Operación real:** no hay despliegue, TLS, secretos productivos ni alertas probadas con una
   notificación real; las mediciones de carga son las de la auditoría anterior (20 000 productos).
7. **Pruebas de carga nuevas:** no ejecutadas en esta sesión por la misma causa.

## 6. Estado Git

- Rama: `fix/production-readiness-remediation`.
- HEAD: `021c09aaeb5987947f16808925674d8c9e9d4e42` (sin cambios de historial, sin commits).
- Sin `push`, sin tags, sin releases, sin publicaciones.
- Archivos modificados: los 14 de la tabla de la sección 3 más `apps/web/features/auth/api.test.ts` y
  los dos ADR nuevos.
- Nota: `packages/api-client/openapi.json` y `src/schema.d.ts` los reescribe `openapi:check` con
  finales de línea LF, sin diferencias de contenido (el `.d.ts` y el JSON son idénticos al índice).

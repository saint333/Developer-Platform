# Validación de la evidencia pendiente de la remediación

- **Fecha:** 2026-12-12
- **Rama:** `fix/production-readiness-remediation`
- **Commit de partida:** `4a6d5a9` (HEAD de la rama; base `021c09a` de `main`). Sin commits nuevos: el
  trabajo de esta sesión no se comiteó por restricción expresa.
- **Cambios en el repositorio:** solo documentación (este informe, el de aislamiento, el de
  certificación y el addendum del ADR 042). No se modificó código de producto.

## 1. Problema original

La certificación anterior dejó sin ejecutar la evidencia que exigía PostgreSQL, Docker y navegador:
suites de integración, drift de Prisma, E2E y verificación de aplicaciones generadas. El dictamen
era «NO APROBADA» con ese argumento.

## 2. Infraestructura usada (aislada y eliminada)

| Recurso | Valor |
|---|---|
| Imagen | `postgres:17-alpine` |
| Contenedor | `platform-aud013-pg17` (nombre exclusivo) |
| Puerto | `55432` (libre; los contenedores existentes usan 5432 y 5433 y no se tocaron) |
| Volumen | `platform-aud013-pg17-data` (exclusivo) |
| Bases | `aud013_test`, `aud013_shadow`, `aud013_generated`, `aud013_generated_shadow`, `aud013_comercio`, `aud013_comercio_shadow`, `aud013_rls` |
| Credenciales | locales y desechables, solo para esta ejecución |

Docker no estaba en marcha al empezar (`failed to connect to the docker API`). Se arrancó Docker
Desktop y los contenedores de otros proyectos (5432, 5433) siguieron intactos. Al terminar se
eliminaron el contenedor y el volumen propios (`docker rm -f`, `docker volume rm`); no existe ningún
recurso `*aud013*` restante.

## 3. Resultados

| Control | Ejecutado | Resultado | Evidencia |
|---|---|---|---|
| Migraciones en PostgreSQL 17 | Sí | `All migrations have been successfully applied` | `prisma migrate deploy` sobre `aud013_test` |
| API integration (12 suites) | Sí | **77/77 pruebas en verde**, 15,5 s | incluye `session.service.integration.spec.ts` y `roles.integration.spec.ts` nuevos |
| Carrera de refresh tokens | Sí | Verde | el sucesor de la petición ganadora rota de nuevo sin 401 |
| Detección de reutilización | Sí | Verde | reutilizar un token consumido revoca la familia |
| Atomicidad de auditoría de roles (5 operaciones) | Sí | Verde | con `AuditService` que falla, ninguna mutación queda; con auditoría correcta hay un único evento |
| Atomicidad del alta de permisos | Sí | Verde | `permissions` + `audit` en la misma transacción |
| `check:prisma-drift` | Sí | Verde, con prueba negativa | `Prisma sin drift: migraciones y schema.prisma coinciden` |
| E2E (`playwright test`, 7 pruebas) | Sí | **7/7 en verde**, 22 s | auth, selector de organización, negocio por UI con dos organizaciones |
| Generada `core,products` | Sí | Verde | 13 suites/84 pruebas de API, 2 archivos de web, drift ±, build, API en :4100, health/login/organizaciones |
| Generada `comercio` (10 módulos) | Sí | Verde | 19 suites/128 pruebas de API, 8 archivos/17 pruebas de web, drift ±, build, API en :4101, health/login/organizaciones |

### 3.1 Incidencia encontrada y su causa

La primera ejecución del E2E dio **3 en verde y 4 en rojo**. La causa no era el producto: el límite
de intentos de login (`LOGIN_THROTTLE_LIMIT`, 5 por IP y 15 min) se agotó por las ejecuciones
previas del mismo día y la API respondió `429`. Se reinició la instancia de prueba con
`LOGIN_THROTTLE_LIMIT=200` (variable admitida por la configuración) y las 7 pruebas pasaron. El
límite por defecto del producto no se cambió en el repositorio.

## 4. Propagación a las aplicaciones generadas

Revisado en el proyecto generado real, no supuesto:

| Archivo | Presente en la app generada |
|---|---|
| `apps/api/src/modules/auth/application/session.service.ts` | Sí: `claimed.count !== 1` ya no revoca la familia y usa `tx` dentro de `$transaction` |
| `apps/api/src/modules/roles/roles.service.ts` | Sí: cinco `$transaction(async (tx) => …)` con `audit.record(entry, tx)` |
| `apps/web/features/auth/api.ts` | Sí: `REFRESH_ATTEMPTS` y el bucle de reintento |

El generador copia los módulos desde los manifiestos, así que las tres correcciones llegan sin
cambios adicionales. Comprobado con `grep` sobre los dos proyectos generados.

## 5. Lo que sigue sin ejecutarse

- Pruebas de carga y medición con `EXPLAIN ANALYZE`: no forman parte de este encargo y no se
  ejecutaron.
- Alertas de Prometheus/Alertmanager con notificación real: no hay entorno desplegado.
- `docker compose` de producción con TLS y secretos reales: fuera de alcance y sin autorización.

## 6. Dictamen de esta validación

La evidencia pendiente **queda ejecutada y en verde** para: integración con PostgreSQL 17, drift de
Prisma, E2E por navegador y dos composiciones generadas completas. Esto cierra el motivo «falta
evidencia» de la certificación anterior; no altera los bloqueos que dependen de infraestructura
externa ni el estado de AUD-013, que se trata en
`docs/audits/2026-12-aislamiento-multiempresa-aud013.md`.

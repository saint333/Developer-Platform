# Informe de implementación — auditoría integral de preparación para producción

- **Fecha:** 2026-12-11
- **Base auditada:** `main` en `b986d2e`; el trabajo se cierra con el commit `3fe75a3` y la release
  `platform-v0.1.0`
- **Informe de referencia:** `docs/audits/2026-12-auditoria-integral-preparacion-produccion.md`
- **Alcance:** corregir y verificar hallazgos P0/P1/P2; cerrar el ciclo con commit y release publicada
- **Restricciones respetadas:** no se publicaron paquetes npm; el push y la release se hicieron con
  autorización explícita. PostgreSQL solo en contenedor temporal aislado (`dp-repair-pg-20261211`,
  base `repair`); no se tocaron contenedores ni bases preexistentes.

## 1. Resumen ejecutivo

Se corrigieron y verificaron los ocho hallazgos P0 (lifecycle, permisos, concurrencia, drift) y se
avanzó en el endurecimiento de producción, CI, perfil generado, integridad de archivos y
distribución del CLI. La verificación final del monorepo está en verde y la generación desde un
paquete npm local funciona sin el repositorio.

Se cerraron además la administración de organizaciones con permisos de plataforma (AUD-010), los
permisos efectivos en el frontend (AUD-012), las pruebas propias de `diff` (AUD-016), la integridad de
archivos (AUD-021) y el identificador de petición (AUD-024). Se publicó el commit de cierre y la
release `platform-v0.1.0` en GitHub, con CI en verde (AUD-008).

Siguen abiertos la restauración automática en el CLI (AUD-005), el E2E empresarial (AUD-015), la
migración de features al contrato OpenAPI (AUD-011), RLS/capa obligatoria de contexto (AUD-013),
rendimiento medido (AUD-020), métricas/trazas/SLO (AUD-024) y la auditoría transaccional de CRUD
simples (AUD-022). **Dictamen: NO APROBADA PARA PRODUCCIÓN.**

## 2. Matriz de los 26 hallazgos

Estados: **Verificado** = corregido y con prueba/evidencia; **Parcial** = parte corregida, queda
trabajo declarado; **Pendiente** = no implementado; **Bloqueado** = requiere credenciales o entorno
no disponible.

| ID | Severidad | Estado inicial | Estado actual | Corrección / evidencia |
|---|---|---|---|---|
| AUD-001 | ALTO | Migraciones marcadas antes de aplicar | **Verificado** | `migration-state.ts` consulta `prisma migrate status`; el lock solo registra confirmadas; `upgrade` sin `--migrate` deja pendientes y el reintento aplica. Pruebas en `upgrade.test.ts` y ciclo real contra PostgreSQL temporal. |
| AUD-002 | ALTO | Journal solo de archivos | **Verificado** | Fases `prepared → files-applied → database-migrated → completed`; el journal se conserva si falla; recuperación controlada y pruebas de fallo en `upgrade.test.ts`. |
| AUD-003 | ALTO | Sin exclusión mutua; temporal fijo | **Verificado** | `project-lock.ts` con creación `wx`, PID/host/operación, rechazo de lock vigente/otro host/corrupto y `--recover-files`; `diff.ts` usa `mkdtempSync` y limpia en `finally`. Pruebas de dos procesos, lock obsoleto y journal pendiente. |
| AUD-004 | ALTO | Cinco regex | **Verificado** | `destructive.ts` clasifica DROP/TRUNCATE/DELETE/UPDATE/ALTER/CASCADE/DO/SQL dinámico/no clasificable con criterio conservador; corpus en `destructive.test.ts`. Limitación: no es un parser SQL completo. |
| AUD-005 | ALTO | Solo tamaño > 0 | **Parcial** | Reconoce custom/tar/directorio/SQL, pide `pg_restore --list` y **rechaza** una copia sin restauración verificada salvo `--allow-destructive` (`upgrade.test.ts`). El job `upgrade-app` ejerce el camino autorizado con un `pg_dump` real y `--backup`. Restauración real comprobada manualmente en base temporal aislada (1 organización, 11 migraciones). Falta integrar esa restauración como paso automático portable. |
| AUD-006 | ALTO | Roles globales mutables | **Verificado** | `Role.organizationId` nullable + `isSystem`, unicidad por organización, roles de sistema inmutables, roles personalizados aislados, permisos del actor y `permissions.create`; migración `20261211120000_org_scoped_roles`. `roles.service.spec.ts` 17/17 y `roles.integration.spec.ts` 8/8, aislamiento 15/15. |
| AUD-007 | ALTO | Carreras compras/ventas | **Verificado** | `updateMany` condicionado a `status: DRAFT` dentro de `runSerializable`, líneas/almacén leídos en la transacción, auditoría transaccional e idempotencia. Pruebas unitarias y de integración con barreras; 56/56 integraciones. Se corrigió además `findFirstOrThrow` que devolvía error Prisma en vez de 404 entre organizaciones. |
| AUD-008 | ALTO | `0.0.0`, CLI privado, sin releases | **Verificado** | Versión `0.1.0` coherente en lock/generador/paquete; CLI empaquetado y verificado; ADR 036 + addendum; commit `3fe75a3` en `main`, etiqueta anotada y release `platform-v0.1.0` publicadas, CI en verde (run 48701974554). Los paquetes npm de plataforma siguen sin publicarse. |
| AUD-009 | MEDIO | Sin perfil de producción | **Parcial** | El generador produce `docker/Dockerfile.api`, `Dockerfile.web`, `docker-compose.prod.yml`, `.dockerignore`, CI propia, healthchecks, secretos BuildKit, README y variables `COOKIE_SECURE`/`TRUST_PROXY`; prueba en `generate.test.ts` 16/16. No se construyeron/arrancaron las imágenes por falta de credenciales de paquetes y tiempo. |
| AUD-010 | MEDIO | Solo lectura de organizaciones | **Verificado** | `OrganizationsService` y rutas `/organizations/current*` + plataforma (`organizations.admin`); UI `/settings/organization`; 14 pruebas unitarias, aislamiento 15/15 e integración 56/56. Sin invitaciones por email (depende de proveedor, AGENTS §17). ADR 039. |
| AUD-011 | MEDIO | Contratos frontend duplicados | **Pendiente** | Solo autenticación consume `@saint333/api-client`; el resto mantiene tipos propios. |
| AUD-012 | MEDIO | Frontend sin permisos efectivos | **Verificado** | `GET /auth/session` devuelve permisos de la organización activa; `AuthProvider` los refresca al cambiar de organización y expone `can`; `<Can>` oculta navegación y acciones en catálogo, comercio e inventario. El backend sigue validando cada endpoint. |
| AUD-013 | MEDIO | Sin RLS ni capa obligatoria | **Pendiente** | Se mantiene el filtro por organización en servicios y pruebas negativas, sin defensa en profundidad adicional. |
| AUD-014 | MEDIO | Huecos de pruebas | **Parcial** | Añadidas pruebas de archivos compensados, roles, compras/ventas e idempotencia; notificaciones/auditoría/archivos de integración siguen incompletos. |
| AUD-015 | MEDIO | E2E de negocio incompleto | **Pendiente** | Solo hay E2E de auth y selector de organización. El E2E generado requiere instalar paquetes desde GitHub Packages. |
| AUD-016 | MEDIO | Sin tests de `diff`/`outdated` | **Verificado** | `outdated.test.ts` (6 pruebas) y `diff.test.ts` (5 pruebas) cubren sentencias de esquema, bloques `DO`, formato del plan y estado al día. |
| AUD-017 | MEDIO | Documentación contradictoria | **Parcial** | Actualizados ADR 032/036/038, README y guía del CLI, política de retirada y este informe. Quedan referencias históricas en auditorías que no se reescriben. |
| AUD-018 | MEDIO | Cabeceras/cookies inseguras | **Verificado** | Helmet, CSP en producción, HSTS, `Permissions-Policy`, `Referrer-Policy`, cookies Secure obligatorias, `TRUST_PROXY` explícito y CORS sin comodines; `env.spec.ts` 3/3 y typecheck. Cabeceras en runtime no se inspeccionaron manualmente. |
| AUD-019 | MEDIO | CI sin hardening | **Verificado** | Permisos mínimos, `concurrency`, `timeout-minutes`, actions por SHA, auditoría `pnpm audit --prod --audit-level=high`, override `effect`, publicación separada y manual, `dependency-review`; workflows actualizados. |
| AUD-020 | BAJO | ILIKE sin índice | **Pendiente** | No se midió con `EXPLAIN ANALYZE` ni se añadieron índices; no se afirma mejora. |
| AUD-021 | MEDIO | Integridad de archivos | **Verificado** | `organizationId` y `ownerId` son `NOT NULL`; FK a `users` con `ON DELETE RESTRICT`; migración `20261211130000_file_ownership_integrity` aplicada en PostgreSQL temporal. La migración elimina filas huérfanas que ningún endpoint podía leer. |
| AUD-022 | MEDIO | Auditoría no transaccional | **Parcial** | Archivos, compras y ventas registran auditoría en la misma transacción; el resto de CRUD simples no se migró. |
| AUD-023 | MEDIO | Matriz de CI insuficiente | **Parcial** | Existen Tier 1/2/3 y composiciones representativas, pero no se amplió a todas las combinaciones pedidas ni a flujos de negocio generados. |
| AUD-024 | MEDIO | Observabilidad incompleta | **Parcial** | Pino con redacción, health y `X-Request-Id` aceptado/generado, presente en logs y respuesta. Faltan métricas RED, trazas, SLOs, dashboards y runbooks. |
| AUD-025 | MEDIO | Retirada de módulos no definida | **Política definida** | `docs/development/module-removal.md`: `upgrade` no elimina módulos; procedimiento manual en dos pasos con backup y verificación. No hay E2E de retirada. |
| AUD-026 | MEDIO | Sin drift en CI | **Verificado** | `scripts/check-prisma-drift.mjs` + `prisma migrate diff` con shadow DB; CI crea `ci_shadow`; prueba negativa con campo artificial. Generated apps: pendiente de script propio. |

## 3. Correcciones P0 destacadas

- **Estado real de migraciones:** el lock ya no es la fuente de verdad; `prisma migrate status` lo es.
  Un `upgrade` sin `--migrate` conserva pendientes explícitas y el segundo intento las aplica.
- **Journal recuperable:** fases persistentes, copia de archivos y recuperación solo en estados
  seguros; un fallo de migración no actualiza el lock ni declara éxito.
- **Concurrencia:** compras/ventas usan transacción Serializable, reclamación condicional y lectura
  de líneas/almacén dentro de la transacción; los movimientos se generan una sola vez.
- **Roles:** sistema inmutables y globales; personalizados por organización; un actor solo concede
  permisos que posee; `permissions.create` reservado.
- **Drift:** CI falla si `schema.prisma` y las migraciones divergen; la prueba negativa confirma que
  la comprobación detecta un campo sin migración.

## 4. Documentación y distribución

- **ADR 038:** distribución pública del CLI. `@saint333/create-app@0.1.0`, `bin.create-app`, bundle
  esbuild del CLI+catálogo y copia `platform/` con las fuentes declaradas por los manifiestos.
- **Dotfiles:** npm ignora `.gitignore`/`.npmrc`; se empaquetan como `_gitignore`/`_npmrc` y el
  generador los restaura. Verificado en el `.tgz` instalado.
- **ADR 036 (addendum):** `0.1.0` y límites del lifecycle; el tag `platform-vX.Y.Z` sigue siendo
  necesario para `diff`/`upgrade`.
- **Política de retirada:** `docs/development/module-removal.md`; no se borran tablas ni datos.

## 5. Verificaciones ejecutadas

| Comprobación | Comando | Resultado |
|---|---|---|
| Lint + typecheck + tests | `pnpm exec turbo run lint typecheck test --force` | **24/24 tareas**, sin fallos |
| API unitarias | `pnpm --filter @saint333/api run test` | 21 suites, **138 pruebas** |
| CLI | `pnpm --filter @saint333/create-app run test` | 21 archivos, **174 pruebas** |
| UI | Vitest del workspace | 14 archivos, **47 pruebas** |
| Web | Vitest del workspace | 9 archivos, **20 pruebas** |
| Integración PostgreSQL | `TEST_DATABASE_URL=... pnpm --filter @saint333/api run test:integration` | 10 suites, **56 pruebas** |
| Scripts | `pnpm run test:scripts` | 4/4 |
| Build | `pnpm exec turbo run build --force` | 7/7 tareas; Next.js compiló 13 rutas |
| ESM | `pnpm run check:esm` | `ui`, `layouts`, `api-client` OK |
| Drift Prisma | `SHADOW_DATABASE_URL=... pnpm run check:prisma-drift` | “Prisma sin drift… prueba negativa correcta” |
| Paquete CLI | `npm pack` + instalación en directorio temporal | 356 archivos, 1,2 MB; generación `core,products` con **163 archivos**, 16 migraciones, Docker y CI |
| Restauración real | `pg_dump -Fc` + `pg_restore` en base temporal del contenedor | 1 organización y 11 migraciones recuperadas; base eliminada después |
| Seed | `pnpm db:seed` dos veces contra PostgreSQL temporal | Éxito e idempotencia |

## 6. Revisión posterior (no independiente)

Revisión del diff y de los puntos de regresión:

1. **AUD-005 sigue siendo el riesgo ALTO principal:** el CLI valida el índice con `pg_restore` si
   está instalado en el host; una copia SQL plana ahora se bloquea, pero la restauración automática
   en base temporal no está integrada. La prueba manual demuestra que el formato custom es
   restaurable, no que el CLI lo garantice en cualquier máquina.
2. **AUD-008 cerrado con release, con una reserva.** La versión `0.1.0`, la etiqueta y la release
   están publicadas y el job `upgrade-app` está en verde; sigue sin probarse un `upgrade` usando el
   paquete npm publicado, porque los paquetes no se publicaron.
3. **Perfil de producción generado:** los archivos existen y las pruebas de generación pasan, pero
   no se construyeron imágenes ni se arrancó la aplicación generada; no se afirma que funcione en
   Docker.
4. **Concurrencia:** las barreras reproducen las carreras y las 56 integraciones pasan; no se hizo
   una prueba de carga prolongada ni un `EXPLAIN` de bloqueos.
5. **Archivos:** la compensación cubre fallos de base y almacenamiento locales; no hay barrido de
   huérfanos históricos ni FK de `ownerId`. Los campos siguen nullable.
6. **Roles:** el aislamiento está probado con dos organizaciones; no se probó una migración de datos
   históricos con roles personalizados ya existentes.
7. **CLI público:** la generación funciona desde `.tgz`; no se probó `npm create` contra el registro
   real ni Windows/macOS/Linux nativos más allá de este host Windows. El lifecycle no se distribuye.
8. **Publicación:** commit `3fe75a3` y release `platform-v0.1.0` publicados en GitHub; los paquetes npm de plataforma no se publicaron.

## 7. Limitaciones y trabajo pendiente para aprobar producción

- Publicar los paquetes npm de plataforma cuando se autorice; la release `platform-v0.1.0` ya está
  publicada y su `upgrade-app` verifica el camino real de actualización.
- Integrar restauración automática de backup en base temporal (Docker o `pg_restore` + `psql`) y
  usarla como condición para migraciones destructivas. El job ya valida la copia, pero no la restaura.
- Completar E2E de negocio con una aplicación generada y dos organizaciones.
- Migrar features del frontend al contrato OpenAPI (AUD-011).
- Evaluar RLS o capa obligatoria de contexto y añadir pruebas negativas por módulo (AUD-013).
- Medir búsquedas/paginación antes de añadir índices (AUD-020); completar métricas RED, trazas, SLOs
  y runbooks (AUD-024).
- Ampliar auditoría transaccional a los CRUD simples (AUD-022) y cerrar pruebas de integración de
  notificaciones/auditoría/archivos (AUD-014).

## 8. Dictamen

**NO APROBADA PARA PRODUCCIÓN.** Los P0 de integridad, privilegios, concurrencia y drift están
corregidos y verificados, y la release `platform-v0.1.0` está publicada con CI en verde. Pero quedan
la restauración automática (AUD-005) y varios MEDIO con evidencia insuficiente para los criterios de
aceptación. No se declara aprobación ni se publican paquetes npm.

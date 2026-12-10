# Validación final independiente — Fase 6 (ciclo de vida de aplicaciones generadas)

- **Fecha:** 2026-12-09
- **Rama:** `feat/phase-6-lifecycle-plan`, commit `e456216` (sin push)
- **Alcance:** verificar los pendientes declarados en
  [`2026-12-auditoria-final-fase-6.md`](2026-12-auditoria-final-fase-6.md) y en
  [`phase-6-lifecycle-plan.md`](phase-6-lifecycle-plan.md), con pruebas reales sobre aplicaciones
  generadas, instaladas y migradas.
- **Método:** inspección del código y del workflow, generación de dos aplicaciones independientes,
  instalación con paquetes locales (`.tgz`), PostgreSQL 17 real, personalizaciones de desarrollador,
  `diff`/`upgrade`, y navegador Chromium con Playwright.
- **Restricciones respetadas:** sin commits, sin push, sin releases, sin publicar paquetes, sin
  fusionar ramas, sin modificar ADR ni código de producto. Las etiquetas usadas fueron temporales y
  se eliminaron al terminar; las bases de datos de prueba se borraron.

> **Actualización (F6.1, 2026-12-10):** los defectos F1, F2, F3, F4 (parcial), F5, F6, F7, F11 y el
> job de CI (F9) se corrigieron; el detalle, las pruebas reales y lo que sigue pendiente están en
> [`2026-12-correcciones-fase-6-1.md`](2026-12-correcciones-fase-6-1.md). Este documento se conserva
> como registro del dictamen original.

## 1. Dictamen

**NO APROBADA.**

La fase protege correctamente el código personalizado —ningún archivo del desarrollador se modificó
ni se eliminó en las pruebas—, pero el camino de actualización **deja la aplicación rota** en el
escenario central de la fase (añadir un módulo a una aplicación ya desplegada):

1. La base de datos queda sin las columnas que el propio esquema exige y la API responde `500`.
2. La aplicación no compila tras el `upgrade` hasta que alguien ejecuta `pnpm db:generate` a mano.
3. Un segundo `upgrade` **elimina 11 archivos** del cliente Prisma: la operación no es idempotente.

Ninguno de los tres se detecta con el job de CI actual, y los tres contradicen criterios de
aceptación explícitos del plan (§13.4 y §13.6).

## 2. Estado de los pendientes

| Pendiente | Estado tras esta validación | Evidencia |
|---|---|---|
| T6.15 — `pnpm db:deploy` dentro de una app generada e instalada | **Cerrado en su forma literal, abierto en su objetivo** | `pnpm db:deploy` aplica 2 migraciones y la segunda ejecución responde «No pending migrations»; pero `upgrade --migrate` produce una base que no coincide con el esquema (§5) |
| T6.17 — fixtures de apps antiguas | **Pendiente** | No existe ninguna etiqueta `platform-v*` en local ni en `origin`; se propone estrategia en §6 |
| T6.18 — job `upgrade-app` en GitHub Actions | **No ejecutado; además insuficiente** | El job existe, pero no instala dependencias, no compila, no prueba ni migra: no habría detectado los fallos de §10 |
| T6.20 — E2E Playwright sobre app actualizada | **Ejecutado y en rojo** | Login correcto en navegador; `/products` y `/categories` devuelven `500` (§8) |
| Primera etiqueta `platform-v*` | **Sin crear** (correcto: es decisión de release) | `git tag --list 'platform-v*'` vacío en local y en `origin`; procedimiento en §9 |

## 3. Pruebas ejecutadas

| # | Prueba | Resultado |
|---|---|---|
| 1 | `pnpm --filter @saint333/create-app build` | Correcto |
| 2 | `pnpm --filter @saint333/create-app test` | 135 pruebas en 17 archivos, verde |
| 3 | `pnpm --filter @saint333/create-app lint` / `typecheck` | Sin errores |
| 4 | Generación `core` (app A) e instalación con `.tgz` locales | 235 archivos, instalación en 42,1 s |
| 5 | `pnpm db:deploy` dentro de la app A | 2 migraciones aplicadas; segunda ejecución idempotente |
| 6 | `pnpm db:seed` | Administrador con `SUPER_ADMIN` |
| 7 | `pnpm typecheck` / `test` / `build` en la app A | Verde; 53 pruebas (ver §10, F10) |
| 8 | API de la app A: `/health`, `/auth/login`, `/users`, `/roles`, `/permissions` | `200` con `X-Organization-Id` |
| 9 | `doctor` tras personalizar | 6 modificados, 1 ausente, 26 nuevos |
| 10 | `diff` sin módulos nuevos | 0 aplicar, 0 eliminar, 33 conservados, 0 conflictos |
| 11 | `upgrade --dry-run --module=products` | 32 aplicar, 3 conflictos, 30 conservados |
| 12 | `upgrade --module=products --migrate` sobre la app A | 32 aplicados, 3 conflictos, migraciones «aplicadas», código `3` |
| 13 | Integridad de las personalizaciones (`sha256sum -c`) | 8/8 archivos byte a byte idénticos |
| 14 | Generación `core` (app B, limpia) + instalación + deploy + seed | Instalación en 33,8 s; 2 migraciones; seed correcto |
| 15 | `upgrade --module=products --migrate` sobre la app B | 35 archivos, 1 migración, código `0` |
| 16 | `pnpm typecheck` en la app B tras el upgrade | **Falla** (cliente Prisma sin regenerar) |
| 17 | `pnpm db:generate` + `typecheck` + `build` | Verde tras el paso manual |
| 18 | `GET /products` y `/categories` en la app B | **`500`**: `column products.organization_id does not exist` |
| 19 | E2E Playwright (login + navegación) | Login `200`; listados `500` |
| 20 | Segundo `upgrade --module=products` (idempotencia) | **1 aplicado, 11 eliminados, 8 conflictos** |
| 21 | `upgrade --to 1.0.0` sin `--allow-major` | Código `4`, sin escribir |
| 22 | `upgrade --to 1.0.0 --allow-major --dry-run` | Código `0`, plan mostrado |
| 23 | Inspección del lock tras el upgrade | 163 archivos, **19 del cliente Prisma**, 163 blobs de línea base |

No se ejecutaron: el job de GitHub Actions (§7), la inyección de fallo de escritura (cubierta por
prueba unitaria, no repetida aquí) y la verificación por hash de que `--dry-run` no escribe (cubierta
por prueba automatizada; en esta sesión solo se comprobó que el plan se genera).

## 4. Pruebas de personalización

Sobre la app A (`core`, instalada, migrada y sembrada) se aplicaron las modificaciones de un equipo
real:

| Escenario | Archivo | Resultado |
|---|---|---|
| Servicio NestJS personalizado | `apps/api/src/modules/custom-report/report.service.ts` (nuevo) | Conservado, `sha256` idéntico |
| Módulo y controlador nuevos | `custom-report.module.ts`, `custom-report.controller.ts`, `index.ts` | Conservados |
| Controlador modificado | `apps/api/src/modules/users/users.controller.ts` (endpoint `:id/summary`) | Conservado |
| Componente React personalizado | `apps/web/components/custom-banner.tsx` (nuevo) | Conservado |
| Formulario con campo adicional | `apps/web/features/auth/login-form.tsx` (`remember`) | Conservado; login sigue funcionando |
| Esquema Prisma modificado | `apps/api/prisma/schema.prisma` (`model CustomNote`) | **Conflicto**, intacto, versión de la plataforma en `.platform-new` |
| Archivo nuevo | los anteriores | Detectados como «nuevos» por `doctor` |
| Archivo eliminado | `apps/api/src/modules/users/users.service.spec.ts` | «Conservar tus borrados» |
| Modificado por ambos | `apps/api/src/app.module.ts`, `apps/web/app/page.tsx` | **Conflicto**, intactos, `.platform-new` |

Resultados:

- `diff` sin módulos nuevos: **0 cambios a aplicar**, todo lo del desarrollador en «conservar».
- `upgrade --dry-run --module=products`: 3 conflictos exactamente donde ambos lados tocaron el mismo
  archivo; ningún archivo del desarrollador en la lista de escritura.
- `upgrade` real: los 8 archivos personalizados quedaron byte a byte idénticos (`sha256sum -c` OK),
  se escribieron 3 `.platform-new` y la copia previa quedó en `.platform/backup/<marca>/`.

Conclusión de esta sección: **la garantía de no sobrescribir código personalizado se cumple**.

## 5. Migraciones

### Lo que funciona

- `pnpm db:deploy` dentro de una aplicación instalada aplica las migraciones compuestas
  (`init_core`, `add_multi_tenancy`) y es idempotente en la segunda ejecución.
- `db:seed` funciona sobre la base migrada.
- `upgrade --migrate` invoca el script de la propia aplicación y reporta «Migraciones aplicadas».
- Un fallo de migración está cubierto por prueba unitaria con runner inyectado (código `5`, copia
  conservada); no se repitió aquí.

### Lo que falla

Al añadir `products` a una aplicación `core` ya migrada, el generador **reescribe una migración ya
aplicada**. `composeMigrations` (`tooling/cli/src/generation/migrations.ts`) filtra sentencias por
composición, así que `20261204120000_add_multi_tenancy` cambia de contenido según los módulos:

```diff
+ ALTER TABLE "categories" ADD COLUMN "organization_id" TEXT;
+ ALTER TABLE "products" ADD COLUMN "organization_id" TEXT;
+ UPDATE "categories" SET "organization_id" = '…';
+ ALTER TABLE "categories" ALTER COLUMN "organization_id" SET NOT NULL;
```

Prisma ya la tenía registrada como aplicada, así que **no ejecuta esas sentencias**: la base queda
sin `organization_id` en `products` y `categories`, mientras `prisma migrate status` responde
«Database schema is up to date!». La API falla en ejecución:

```
GET /products → 500
column `products.organization_id` does not exist
```

Esto contradice ADR 035 §1 («una versión nueva de un módulo **añade** carpetas de migración; nunca
modifica ni borra una migración ya publicada») y el criterio §13.4 del plan.

### Recuperación: qué es reversible y qué no

| Situación | Recuperable | Cómo |
|---|---|---|
| Escritura de archivos interrumpida | Sí, automático | Journal + `.platform/backup/<marca>/`; código `2` |
| Conflicto de merge | Sí, manual | Archivo intacto + `<ruta>.platform-new` |
| Migración fallida | Parcial | Archivos ya aplicados; la base se recupera con un `pg_dump` **que el usuario debe tener**: el CLI no lo hace |
| Migración ya aplicada reescrita (este caso) | **No automático** | Migración compensatoria escrita a mano o restauración de base |
| Borrado de artefactos por segundo `upgrade` | Sí, manual | `pnpm db:generate` regenera el cliente; no hay comando de restauración |

**No existe rollback de base de datos** y esta validación no lo ha demostrado: el CLI no ejecuta
`pg_dump`, no detecta migraciones destructivas y no implementa expand/contract (ADR 035 §3–§4).

## 6. Fixtures históricos (T6.17): estrategia propuesta

No hay releases históricos: cualquier fixture creado hoy tendría que fingir una procedencia que no
existe. Estrategia reproducible, sin inventar versiones:

1. **Fixture = aplicación generada desde una etiqueta oficial.** `scripts/make-fixture.sh <tag>
   <módulos>` ejecuta `git archive` de `platform-v<X.Y.Z>`, genera la app con ese árbol y la empaqueta
   como `tooling/cli/fixtures/<X.Y.Z>/<composición>.tgz`.
2. **Manifiesto junto al tarball**: versión de plataforma y generador, módulos, tenancy, `sha256` del
   tarball y fecha. Sin manifiesto, el fixture no se usa.
3. **Regeneración determinista**: el script se ejecuta desde la etiqueta, nunca desde `main`, y el
   `sha256` se compara en CI para detectar deriva.
4. **Hasta la primera release**: no se crean fixtures. El job de CI usa una etiqueta temporal del
   propio commit (como hoy) y cualquier fixture futuro se marcará `pre-release`, nunca como versión
   publicada.
5. **Consumo**: el job `upgrade-app` instala el fixture N-1, ejecuta `upgrade` a N y valida el
   resultado; es la única forma de probar saltos reales entre versiones.

## 7. GitHub Actions (T6.18)

**No ejecutado.** Este entorno no puede lanzar el workflow sin push (prohibido) y `ci.yml` no declara
`workflow_dispatch`; se dispara con `push` a `main` o `pull_request`.

Procedimiento correcto para ejecutarlo:

1. Abrir una PR desde `feat/phase-6-lifecycle-plan` (el evento `pull_request` ya está configurado).
2. El job `upgrade-app` etiqueta el commit con `platform-v0.0.0`, genera una app `core`, comprueba
   `doctor` y `diff`, añade `products` con `upgrade` y verifica config, historial y copia.
3. Revisar el resultado en la pestaña Actions de la PR.

Debilidades del job actual, que explican por qué no habría detectado los fallos de §10:

- No instala las dependencias de la aplicación generada (no hay `.tgz` ni overrides), así que no
  puede ejecutar `db:deploy`, `typecheck`, `test` ni `build`.
- No usa PostgreSQL: `--migrate` no se prueba.
- No ejecuta un segundo `upgrade`, que es donde aparece el borrado de artefactos.
- Crea la etiqueta sin comprobar si ya existe: en un repositorio con `platform-v0.0.0` publicado, el
  job fallaría.

## 8. Playwright E2E (T6.20)

Ejecutado con Chromium sobre la app B actualizada (API en `:4000`, web en `:3000`):

| Paso | Resultado |
|---|---|
| Carga de `/` | Formulario de login presente |
| Login con `admin@example.com` | `POST /auth/login` → `200`; redirección a `/catalog/categories` |
| Navegación a `/catalog/products` | Página renderizada con su formulario |
| Carga de datos | `GET /products` → `500`, `GET /categories` → `500` |

El E2E **no se sustituyó por pruebas unitarias**: se condujo un navegador real contra la aplicación
real. El resultado es que la autenticación y la navegación funcionan, pero los listados del módulo
añadido no, por el defecto de migraciones de §5.

## 9. Etiquetas y releases

Estado: **no existe ninguna etiqueta `platform-v*`**, ni local ni en `origin`. Es correcto: crearla es
una decisión de release, no de código, y no se autorizó.

Procedimiento verificado como requisito previo (no ejecutado):

1. Rama `main`, árbol limpio y CI en verde.
2. Commit de referencia revisado; `PLATFORM_VERSION` y `GENERATOR_VERSION` (`0.0.0`) coherentes con la
   etiqueta y atados por test a `tooling/cli/package.json`.
3. Artefactos disponibles: `ui@0.1.2`, `layouts@0.1.2`, `api-client@0.2.0` publicados en GitHub
   Packages.
4. `git tag -a platform-v0.0.0 -m "…"` y `git push origin platform-v0.0.0` (solo con autorización).
5. Tras la etiqueta, `diff`/`upgrade` dejan de depender de etiquetas temporales y T6.17 puede generar
   fixtures reales.

En esta validación se usaron `platform-v0.0.0` y `platform-v1.0.0` **temporales**, eliminadas al
terminar; no se alteró el historial compartido.

## 10. Problemas encontrados

| ID | Severidad | Problema | Evidencia | Causa |
|---|---|---|---|---|
| F1 | **Crítica** | Añadir un módulo reescribe una migración ya aplicada; la base queda sin `organization_id` y la API responde `500` | `column products.organization_id does not exist`; `migrate status` dice «up to date» | `composeMigrations` filtra SQL por composición; el nombre de carpeta se reutiliza con contenido distinto |
| F2 | **Alta** | Tras `upgrade`, la app no compila ni sirve los módulos nuevos | `TS2694: no exported member 'CategorySelect'`; `/products` → `403` hasta `db:seed` | `upgrade` no ejecuta `prisma generate` ni `db:seed`; no se documentan como pasos posteriores |
| F3 | **Crítica** | El segundo `upgrade` elimina 11 archivos del cliente Prisma y abre 8 conflictos | `aplicados=1 eliminados=11 conflictos=8`; `models/` pasa de 14 a 3 archivos | El lock y la línea base registran artefactos de `prisma generate` como archivos del proyecto |
| F4 | Media | `doctor`/`diff` reportan ruido de artefactos en una app recién instalada | 26 «nuevos» tras `pnpm install`; 8 modificados y 4 nuevos tras el upgrade | `listProjectFiles` no ignora `prisma/generated`, `*.tsbuildinfo` ni `next-env.d.ts` |
| F5 | Media | No hay `pg_dump` ni detección de migraciones destructivas | No existe ninguna referencia a `pg_dump` en el código | ADR 035 §3 y §6 prometen algo que no está implementado |
| F6 | Baja | `README.md` (`user-owned`) se sobrescribe si no está modificado | Aparece en «Añadir o actualizar» y se escribe | El merge no consulta el `owner` del lock; la clase solo se registra |
| F7 | Baja | ADR 035 §6 dice `.platform/history.jsonl`; el código escribe `.platform/history.log` | `history.log` en las apps generadas | Divergencia documento/código |
| F8 | Baja | `docs/development/generated-apps.md` indica `pnpm db:migrate` en una app generada, donde no existe, y afirma que el CLI no añade módulos | `db:migrate` solo existe en `apps/api` del monorepo | Documentación no actualizada tras T6.16 |
| F9 | Media | El job `upgrade-app` no valida instalación, compilación, pruebas ni migraciones | §7 | Job escrito como smoke test del CLI |
| F10 | Baja | La suite de la app generada falla si se cambia `API_CORS_ORIGIN` | 1 de 53 pruebas en rojo con `:3200` | `csrf.guard.spec.ts` fija `http://localhost:3000` |
| F11 | Baja | El mensaje de salto major lista archivos «eliminados» aunque no se escribió nada | `12 archivo(s) eliminados` con código `4` | Se formatea el plan antes de decidir la incompatibilidad |

## 11. Correcciones realizadas

**Ninguna.** No se autorizaron cambios de código y los defectos F1–F3 exigen decisiones de diseño
(migraciones por módulo o rechazo de migraciones reescritas; pasos posteriores al `upgrade`;
exclusión de artefactos del lock), no parches locales. El repositorio queda sin modificar: `git
status` limpio, sin etiquetas, sin commits y sin push.

## 12. Criterios de aceptación del plan (§13)

| # | Criterio | Resultado |
|---|---|---|
| 1 | Ningún archivo del desarrollador modificado o eliminado sin decisión explícita | **Cumple** (`sha256sum -c` 8/8, conflictos intactos) |
| 2 | Actualización interrumpida deja el árbol inicial o el final | **Cumple** por prueba automatizada; no re-ejecutado en esta sesión |
| 3 | `--dry-run` no escribe ni un byte | **Cumple** por prueba automatizada; en esta sesión solo se verificó el plan |
| 4 | Toda migración destructiva exige backup previo | **No cumple** (F5) |
| 5 | Los 12 escenarios de §10.3 pasan en CI | **No cumple**: CI no ejecutado y varios escenarios fallan en local |
| 6 | `upgrade` repetido es idempotente y determinista | **No cumple** (F3) |

## 13. Riesgos restantes

- **Pérdida de datos silenciosa**: una migración reescrita no se ejecuta y nadie lo detecta; el
  `500` aparece en producción, no en el `upgrade`.
- **Confianza falsa**: `prisma migrate status` y `upgrade` reportan éxito con la base desalineada.
- **Daño por repetición**: ejecutar `upgrade` dos veces borra archivos; un reintento tras un fallo
  de red puede destruir el cliente Prisma.
- **Sin red de seguridad de base**: no hay `pg_dump` automático ni detección de operaciones
  destructivas.
- **CI que no prueba lo que promete**: el job verde no implica una actualización funcional.

## 14. Condiciones para aprobar

1. Corregir F1: migraciones por módulo (carpetas propias) o rechazo explícito de un `upgrade` que
   reescriba una migración ya aplicada, con código de salida propio.
2. Corregir F2: ejecutar `prisma generate` (y sembrar permisos) como parte del `upgrade`, o
   documentarlo como paso obligatorio y verificarlo.
3. Corregir F3/F4: excluir del lock y de la línea base los artefactos (`prisma/generated`,
   `*.tsbuildinfo`, `next-env.d.ts`) y demostrar que dos `upgrade` consecutivos no cambian nada.
4. Resolver F5: `pg_dump` obligatorio antes de migraciones destructivas o negativa explícita.
5. Reforzar F9: el job debe instalar, migrar, compilar, probar y repetir el `upgrade`.
6. Repetir T6.20 sobre una app actualizada y obtener login, navegación y listados en verde.

## 15. Reproducción

```bash
pnpm --filter @saint333/create-app run build
git tag platform-v0.0.0 HEAD                 # etiqueta temporal; borrar al terminar
for p in design-system config-tailwind ui layouts api-client; do
  pnpm --filter "@saint333/$p" pack --pack-destination /tmp/artifacts
done
node tooling/cli/dist/index.js demo --modules=core --out=/tmp/app --no-git --no-install
# añadir overrides de los .tgz en pnpm-workspace.yaml, .env con DATABASE_URL y pnpm install
cd /tmp/app/demo && pnpm db:deploy && pnpm db:seed
node <repo>/tooling/cli/dist/saint333.js upgrade --module=products --migrate --dir /tmp/app/demo
pnpm typecheck                               # falla: cliente Prisma sin regenerar
pnpm db:generate && pnpm db:seed && pnpm build
# GET /products → 500: column products.organization_id does not exist
node <repo>/tooling/cli/dist/saint333.js upgrade --module=products --dir /tmp/app/demo
# segundo upgrade: 11 archivos eliminados, 8 conflictos
git tag -d platform-v0.0.0
```

## 16. Conclusión

La Fase 6 resuelve bien la parte difícil del merge: identifica qué tocó el desarrollador, no
sobrescribe nada sin decisión y deja la versión de la plataforma al lado para revisarla. Lo que no
está resuelto es el efecto de la actualización sobre la base de datos y sobre los artefactos
generados, y eso convierte el escenario principal de la fase —añadir un módulo a una aplicación en
uso— en una aplicación que responde `500` y que un segundo intento puede dañar aún más.

Con los criterios del propio plan, la fase **no puede declararse cerrada**.

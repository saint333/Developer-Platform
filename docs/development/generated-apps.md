# Aplicaciones generadas

Un proyecto generado es independiente: repositorio, base de datos, variables de entorno, despliegue
y ciclo de desarrollo propios. No depende del monorepo ni del CLI en runtime.

## Qué contiene

- `apps/api`: NestJS con los módulos de la composición, `schema.prisma` y migraciones reales
  filtradas por sentencia, seed con los permisos de los módulos y `platform.config.json`.
- `apps/web`: Next.js con las páginas y features de los módulos seleccionados, navegación y cliente
  API tipado.
- Configuración: `.env.example`, `docker-compose.yml`, `.npmrc`, README, scripts de raíz y
  `platform.config.json` con los módulos resueltos.
- Metadatos de procedencia: `platform.lock.json` y `.platform/baseline/` (ADR 033).
- Pruebas: unitarias de los módulos y, si la composición las soporta, las transversales
  (`organization-isolation.integration.spec.ts`). Las omitidas se listan como advertencia.

`platform.config.json` registra la selección resuelta:

```json
{ "name": "mi-tienda", "template": "app", "modules": ["auth", "users", "products"], "tenancyMode": "multi" }
```

## Metadatos de procedencia

`platform.lock.json` es propiedad de la herramienta y no se edita a mano. Registra la versión de
plataforma y del generador, la plantilla, el modo de tenancy, la versión de cada módulo, las
versiones de los paquetes `@saint333/*`, las migraciones incluidas, el hash del esquema y el hash
SHA-256 de cada archivo con su clase de ownership (ADR 034):

- `managed`: configuración e infraestructura que debe seguir a la plataforma.
- `mergeable`: código generado que puedes modificar (esquema, seed, `AppModule`, navegación,
  módulos de negocio).
- `user-owned`: `README.md`; la plataforma no lo sobrescribe nunca.

`.platform/baseline/<sha256>` conserva el contenido exacto de cada archivo en el momento de la
generación, deduplicado por hash. Es la base del merge de tres vías del actualizador de Fase 6.
Ambos artefactos se versionan en el repositorio de la aplicación: no contienen secretos.

El proyecto se escribe con fin de línea LF y los hashes se calculan sobre ese contenido, así que la
línea base no depende de `core.autocrlf`: `saint333 diff` tampoco cuenta un cambio CRLF/LF como
cambio del desarrollador. `diff` compara contra una etiqueta `platform-v<X.Y.Z>` del repositorio de
la plataforma y falla con código `1` si no existe, en lugar de inventar un destino.

## Puesta en marcha

```bash
cd mi-tienda
cp .env.example .env   # ajusta POSTGRES_PORT si 5433 está ocupado
# define SEED_ADMIN_PASSWORD y JWT_SECRET en .env
docker compose up -d postgres
pnpm install
pnpm db:deploy
pnpm db:seed
pnpm dev               # API en :4000, web en :3000
```

Verificación completa del proyecto:

```bash
pnpm typecheck
pnpm test
pnpm build
```

La integración contra PostgreSQL usa `TEST_DATABASE_URL`; nunca se omite en silencio:

```bash
TEST_DATABASE_URL='postgresql://.../mi_tienda_test?schema=public' pnpm --filter ./apps/api test:integration
```

## Dependencias de los paquetes de plataforma

El proyecto generado fija versiones explícitas de `@saint333/ui`, `@saint333/layouts` y
`@saint333/api-client` y las instala desde GitHub Packages. Para verificar sin credenciales, CI
empaqueta los paquetes del monorepo como `.tgz` y añade `pnpm.overrides` locales
(`scripts/verify-generated-app.sh`); el proyecto generado no se modifica en el repositorio.

## Actualizar una aplicación generada

`saint333 doctor`, `saint333 outdated` y `saint333 diff` informan sin escribir: estado de los
metadatos, archivos que tocaste, migraciones no declaradas, paquetes con actualización disponible y
qué cambiaría pasar a una versión de la plataforma. `saint333 upgrade` aplica ese plan:

```bash
saint333 upgrade --check            # plan y código 3 si hay conflictos; no escribe
saint333 upgrade                    # aplica altas, bajas y actualizaciones seguras
saint333 upgrade --module=products  # añade un módulo a la composición
saint333 upgrade --migrate          # aplica además las migraciones pendientes
saint333 upgrade --migrate --backup=/ruta/copia.dump   # autoriza una migración destructiva
saint333 upgrade --migrate --allow-destructive         # asume el riesgo sin copia
```

Nunca sobrescribe código personalizado:

- Solo se escriben los casos sin conflicto. Si ambos lados cambiaron, el archivo queda intacto y la
  versión de la plataforma aparece en `<ruta>.platform-new` para revisarla a mano; el comando sale
  con código `3`.
- El ownership del lock se consulta siempre: un archivo `user-owned` (hoy `README.md`) no se
  sobrescribe ni se borra, aunque no coincida con la versión de la plataforma.
- Antes de escribir nada se copia el original a `.platform/backup/<marca>/` y se anota un journal.
  Si una escritura falla a mitad, el árbol se restaura desde la copia y el código es `2`.
- `platform.lock.json` y la línea base se recalculan con el contenido real del proyecto y cada
  operación añade una línea a `.platform/history.log`.
- Un salto de versión mayor exige `--allow-major`; sin él no se escribe nada (código `4`).
- No existe retirada de módulos en esta fase (ADR 036): añadir sí, quitar no.

### Migraciones y esquema

El contenido de una migración es **estático**: el generador divide cada migración del repositorio en
una migración por módulo propietario (`<origen>_<NN>_<módulo>`) y nunca cambia el contenido de una
migración que la aplicación ya tiene (ADR 037). Añadir un módulo añade sus migraciones; no reescribe
las aplicadas. Por eso una aplicación `core` que añade `products` recibe
`20261201025739_add_catalog_02_products` y `20261204120000_add_multi_tenancy_06_products`, y conserva
las migraciones `core` byte a byte.

`--migrate` aplica las pendientes con `prisma migrate deploy` y después comprueba que la base real
coincide con el esquema (`prisma migrate diff --from-config-datasource --to-schema`). Si no coincide,
la actualización **no** se reporta como correcta: código `5`.

Una migración pendiente que contiene `DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, `DELETE FROM` o un
cambio de tipo de columna se rechaza antes de escribir nada (código `6`) salvo que indiques una
copia con `--backup=<archivo existente y no vacío>` o autorices con `--allow-destructive`. El CLI no
crea la copia de la base de datos por ti: la generas con
`pg_dump "$DATABASE_URL" -Fc -f copia.dump`. **No hay rollback automático de la base**; para
recuperarla se usa `pg_restore`. La copia de `.platform/backup/` es solo de los archivos de código
que la actualización modificó.

#### Aplicaciones generadas antes de la Fase 6.1

Aquellas aplicaciones conservan `20261204120000_add_multi_tenancy/migration.sql` con el bloque `DO`
único y las migraciones con el nombre anterior. No es un error y no hay que editarlas:

- `prisma migrate deploy` (y `saint333 upgrade --migrate`) no revalida el contenido de una migración
  ya registrada, así que el historial sigue siendo válido.
- `prisma migrate dev` puede detectar la diferencia y pedir un reset del historial. No lo aceptes para
  «arreglar» la migración: los cambios se aplican con `migrate deploy`.
- Los módulos nuevos llegan con nombres `<origen>_<NN>_<módulo>`; la migración antigua se conserva y
  `upgrade` no la reescribe.
- La edición de esa migración fue una excepción única de la Fase 6.1, registrada en ADR 035 §7. No se
  autoriza a editar otras migraciones aplicadas.

### Cliente Prisma y permisos

Cuando el esquema o las migraciones cambian y hay dependencias instaladas, `upgrade` ejecuta
`pnpm db:generate` para regenerar el cliente Prisma: la aplicación compila sin pasos manuales. Si no
hay `node_modules`, avisa y deja el comando para después de `pnpm install` (que ya lo hace en
`postinstall`).

Los permisos de los módulos nuevos se sincronizan con `pnpm db:sync-permissions`, que ejecuta
`prisma/seed.ts --permissions-only`: solo hace upserts de permisos y de la composición de los roles
de sistema (`SUPER_ADMIN` y `VIEWER`). Es idempotente y no crea usuarios, no toca datos de negocio y no reinicia nada; no se
ejecuta el seed completo.

### Archivos derivados

No entran en el lock ni en la línea base, y por tanto no se consideran cambios del desarrollador ni
se copian ni se borran al actualizar: `apps/api/src/infrastructure/prisma/generated/` (cliente
Prisma), `*.tsbuildinfo`, `apps/web/next-env.d.ts`, `.next/`, `dist/`, `node_modules/`, `.turbo/` y
`.eslintcache`. Se siguen generando con las herramientas que corresponda (`prisma generate`,
`pnpm build`).

### Códigos de salida de `upgrade`

| Código | Significado |
|---|---|
| `0` | Aplicado o ya al día |
| `1` | Uso o metadatos inválidos |
| `2` | Escritura fallida y restaurada, o un paso posterior (Prisma/permisos) falló |
| `3` | Conflictos; no se sobrescribió nada |
| `4` | Salto de versión mayor sin `--allow-major` |
| `5` | Migración fallida o esquema desalineado |
| `6` | Migración destructiva sin copia ni autorización |

## Perfil de producción generado

El proyecto incluye `docker/Dockerfile.api`, `docker/Dockerfile.web` (multi-stage),
`docker-compose.prod.yml`, `.dockerignore`, `.github/workflows/ci.yml`, healthchecks de API y
frontend, scripts de migración/inicio, `.env.example` con `COOKIE_SECURE`/`TRUST_PROXY` y un README
con el procedimiento.

**Verificado el 2026-12-11** con una aplicación `core` + 9 módulos de negocio (282 archivos, 21
modelos, 29 migraciones): `docker compose -f docker-compose.prod.yml build` construyó
`docker-cert-api` y `docker-cert-web`; `up -d` levantó PostgreSQL 17, API y frontend con
healthchecks en verde; las migraciones se aplicaron al arrancar; `db:seed` creó el administrador;
login (200), `GET /products` (200), `POST /products` (201), `GET /reports/overview` (200) y
`GET /sales` (200) funcionaron; tras `docker compose restart api` la sesión y el producto seguían
existiendo. Las imágenes se redujeron con `pnpm deploy --prod --legacy` en la API y
`output: "standalone"` en Next: 796 MB y 301 MB respectivamente, verificadas con el stack completo,
reinicio y persistencia. La API conserva `prisma` y `tsx` en producción para migrar y sembrar desde
el contenedor.

Los paquetes `@saint333/*` se resolvieron con `.tgz` locales en `vendor/` y overrides de
`pnpm-workspace.yaml` (`file:vendor/...`), sin credenciales de GitHub Packages.

## Riesgos conocidos

Documentados en el cierre formal de la Fase 6 (`docs/audits/2026-12-cierre-formal-fase-6.md`); no están
resueltos y no se ocultan:

1. **Restauración de metadatos.** La copia y el journal cubren los archivos del proyecto. Si falla la
   escritura posterior de `platform.lock.json`, la línea base o `.platform/history.log` (por ejemplo,
   disco lleno), el árbol queda actualizado pero los metadatos no, y el comando puede salir con `1`.
   Se corrige volviendo a ejecutar `saint333 doctor` y `saint333 upgrade` para recalcularlos.
2. **Restauración verificable (resuelto, ADR 040).** `upgrade` restaura la copia en una base
   temporal aislada antes de una migración destructiva; `verify-backup` permite probarla sin
   upgrade. Con PostgreSQL 17 real se restauraron dumps custom y SQL plano (23 tablas, 12
   migraciones) y se rechazaron copias corrupta, vacía y de otra base. Sin `pg_restore`/`psql` ni
   Docker la verificación falla y el upgrade destructivo se bloquea.
3. **Cobertura de `diff.js`.** La clasificación del plan (migraciones inmutables, `user-owned` y
   deduplicación) no tiene pruebas unitarias propias; la cubren las de `merge`/`upgrade` y el job
   `upgrade-app` de CI. Un cambio ahí puede tardar en detectarse.
4. **Prueba inestable no identificada.** Una ejecución de `pnpm test` en la raíz falló una vez con 4
   pruebas del CLI; no se registraron sus nombres y no se ha reproducido en siete ejecuciones
   completas ni en CI. Si vuelve a aparecer, conserva el log completo.
5. **Directorio temporal de `diff`.** Resuelto: usa `mkdtempSync` y limpia en `finally`, por lo que
   dos `diff` concurrentes no comparten rutas.
6. **Lifecycle desde npm.** `saint333 diff/upgrade` busca etiquetas `platform-v*` en la raíz de la
   plataforma; una instalación npm no es un repositorio. El lifecycle se ejecuta desde el monorepo
   (ADR 038). Además, `diff` falla si la etiqueta objetivo no contiene archivos nuevos del árbol
   actual, como `common/metrics`; para comparar hay que crear una etiqueta nueva.
7. **Observabilidad.** Las apps nuevas incluyen `GET /health/metrics` y `X-Request-Id`; las reglas de
   alerta y el dashboard están versionados en `docs/development/observability/`, pero no se despliega
   Prometheus/Alertmanager/Grafana ni hay trazas.

## Añadir o quitar módulos después

Añadir es un caso de `upgrade`: `saint333 upgrade --module=products --migrate` copia los artefactos
del módulo (según el manifiesto), actualiza el esquema compuesto, el seed, el `AppModule`, la
navegación y `platform.config.json`, aplica las migraciones nuevas y regenera el cliente Prisma.
Quitar un módulo no está soportado por `upgrade`; el procedimiento manual y sus límites están en
`docs/development/module-removal.md`.

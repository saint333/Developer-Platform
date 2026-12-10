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

`saint333 doctor`, `saint333 outdated` y `saint333 diff` ya están disponibles y son de solo lectura:
informan del estado de los metadatos, de los archivos que tocaste, de las migraciones no declaradas,
de los paquetes con actualización disponible y de qué cambiaría una actualización a una versión de
la plataforma. `upgrade` (aplicar ese plan) es el resto de Fase 6 y **todavía no está implementado**.
Mientras tanto, no se regenera encima de un proyecto con contenido. Para incorporar cambios:

1. Genera una composición nueva en otro directorio y compara.
2. Copia los archivos que correspondan o aplica la migración nueva con `pnpm db:migrate`.
3. No edites migraciones ya aplicadas; crea una nueva.

`platform.lock.json` y `.platform/baseline/` ya registran el punto de partida, así que una
aplicación generada desde F6.1 podrá actualizarse sin perder personalizaciones cuando el
actualizador esté disponible. Las generadas antes no tienen línea base y requerirán una adopción
explícita.

## Añadir o quitar módulos después

El generador no recompone un proyecto existente. Añadir un módulo implica copiar sus artefactos
(según el manifiesto), actualizar el esquema y las migraciones, el seed, el `AppModule`, la
navegación y `platform.config.json`; el CLI no hace ese trabajo incremental. Es una limitación
conocida, no un comportamiento accidental.

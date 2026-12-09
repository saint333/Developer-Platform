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
- Pruebas: unitarias de los módulos y, si la composición las soporta, las transversales
  (`organization-isolation.integration.spec.ts`). Las omitidas se listan como advertencia.

`platform.config.json` registra la selección resuelta:

```json
{ "name": "mi-tienda", "template": "app", "modules": ["auth", "users", "products"], "tenancyMode": "multi" }
```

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

No se regenera encima de un proyecto con contenido. Para incorporar cambios:

1. Genera una composición nueva en otro directorio y compara.
2. Copia los archivos que correspondan o aplica la migración nueva con `pnpm db:migrate`.
3. No edites migraciones ya aplicadas; crea una nueva.

## Añadir o quitar módulos después

El generador no recompone un proyecto existente. Añadir un módulo implica copiar sus artefactos
(según el manifiesto), actualizar el esquema y las migraciones, el seed, el `AppModule`, la
navegación y `platform.config.json`; el CLI no hace ese trabajo incremental. Es una limitación
conocida, no un comportamiento accidental.

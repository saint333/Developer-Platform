# create-saintstack-app

CLI que genera una aplicación independiente a partir de una composición de módulos del catálogo de
la plataforma (ADR 038, ADR 043). Se distribuye como paquete npm `create-saintstack-app`; incluye el catálogo,
las plantillas y las fuentes necesarias para generar, sin depender del repositorio. La versión `0.1.1`
está publicada en npm como `latest`.

```bash
npm create saintstack-app@latest tienda-1
# equivale a
npx create-saintstack-app@latest tienda-1
```

Desde el repositorio, durante el desarrollo:

```bash
pnpm --filter create-saintstack-app build
node dist/index.js --list-modules
node dist/index.js mi-tienda --modules=core,products --out=..
```

- `--modules=core,products` elige la composición; `--preset=core` expande un preset.
- `--tenancy=single|multi` fija el modo; `--template=app` elige la plantilla.
- `--no-install` y `--no-git` generan sin instalar dependencias ni inicializar Git.
- `--preview` muestra el proyecto sin escribir; `--plan` muestra la composición resuelta.
- `--validate-config` valida un `platform.config.json`.
- Código `0`: completado; `1`: no se escribió nada; `2`: escrito pero falló `pnpm install`.

`build` ejecuta `tsc` y `scripts/build-package.mjs`, que bundlea el CLI y prepara `platform/`.
Antes de publicar, comprobar el contenido con `npm pack --dry-run` e instalar el `.tgz` en un
directorio temporal para generar una aplicación real. `pnpm test` incluye `packaging.test.ts`, que
exige que el catálogo declare cada archivo que el generador lee: sin eso el paquete publicado falla
al generar (ADR 048).

## Ciclo de vida desde el paquete

El mismo paquete trae `saintstack` (alias `saint333`) para revisar y actualizar una aplicación
generada (ADR 033–036). Instalado desde npm no hay repositorio ni etiquetas git, así que la versión
destino es la copia `platform/` incluida, es decir la versión instalada (ADR 048):

```bash
npx saint333 doctor          # metadatos, integridad de archivos y migraciones pendientes
npx saint333 diff            # plan de cambios contra la versión instalada
npx saint333 upgrade --check # el mismo plan, sin escribir nada
```

`diff` y `upgrade` solo llevan a la versión que se tiene instalada; para actualizar de versión hay
que instalar el paquete nuevo. El resto del ciclo (aplicar cambios, migrar, fusionar) se ejecuta
sobre el proyecto ya generado.

Documentación completa: [`docs/development/cli.md`](../../docs/development/cli.md).

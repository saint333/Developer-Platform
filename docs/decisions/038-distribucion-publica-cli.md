# ADR 038 — Distribución pública del CLI como paquete npm

- **Estado:** Aceptado (implementación preparada, sin publicar)
- **Fecha:** 2026-12-10
- **Fase:** FASE 6 (CLI generador)
- **Relacionado:** ADR 017 (CLI y plantillas), ADR 028 (catálogo), ADR 029 (generador), ADR 032 (distribución repo-local, sustituido)

## Contexto

El CLI compone cada aplicación leyendo fuentes del monorepo: la plantilla, el catálogo, el esquema
Prisma, las migraciones, el código de los módulos y la configuración base. La distribución repo-local
(ADR 032) obliga a clonar Developer Platform y construir el CLI antes de generar nada.

El objetivo es que un desarrollador ejecute `npm create @saint333/app tienda-1` y obtenga una
aplicación independiente sin tener el repositorio en su máquina. Publicar solo `dist` no funciona:
el CLI arranca pero no encuentra las fuentes.

## Decisión

El paquete `@saint333/create-app` (versión `0.1.0`) se distribuye desde el registro público de npm
con estas reglas:

- **Ejecutable:** `bin.create-app` apunta a `dist/index.js`. `npm create @saint333/app` resuelve al
  paquete `@saint333/create-app`; `npx @saint333/create-app` usa el mismo binario.
- **Código y catálogo:** `scripts/build-package.mjs` empaqueta `src/index.ts` y `src/saint333.ts`
  con esbuild (formato ESM, Node 20+, source maps). El catálogo queda dentro del bundle: el paquete
  instalado no necesita resolver `@saint333/module-catalog` desde un registry.
- **Fuentes de generación:** se copian a `platform/` exactamente los archivos declarados por los
  manifiestos (`apps/api/prisma`, migraciones, código de módulos, frontend, configuración y
  plantilla). El script falla si un archivo declarado no existe, de modo que el paquete nunca se
  publica incompleto.
- **Dotfiles:** npm ignora `.gitignore` y `.npmrc` en cualquier nivel del paquete. La copia los
  guarda como `_gitignore` y `_npmrc`; el generador los reconoce y escribe el nombre correcto en
  la aplicación. `npm pack` verificado incluye ambos.
- **Detección de raíz:** `findPlatformRoot` prefiere el repositorio cuando existen las fuentes vivas
  y, si no, localiza `platform/` subiendo desde `dist`. El lifecycle sigue necesitando etiquetas Git
  de la plataforma y se ejecuta desde el repositorio; el paquete público cubre generación.
- **Metadatos:** `files` publica `dist`, `platform` y el README; `publishConfig` fija el registro
  público y `engines.node` exige `>=20.19`. La versión del lock y la del generador coinciden con
  `package.json` (prueba `version.test.ts`).

## Consecuencias

- La generación funciona desde una instalación local del `.tgz`, sin monorepo: verificado con
  `npm pack` e instalación en un directorio temporal (`core,products`, 163 archivos, 16
  migraciones, Docker y CI incluidos).
- El paquete pesa ~1,2 MB comprimido porque incluye las fuentes reales; es el coste de que las
  aplicaciones generadas sean independientes.
- Cambiar un manifiesto sin añadir su archivo rompe el build del paquete, no la generación del
  usuario.
- Publicar requiere credenciales y una release; no forma parte de este cambio. El lifecycle
  (`diff`, `upgrade`) desde un paquete instalado queda pendiente de un diseño de versiones
  descargables.

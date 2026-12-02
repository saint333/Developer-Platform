# __PROJECT_NAME__

Proyecto generado con `@saint333/create-app` (ADR 017). Es independiente del monorepo: tiene su
propio repositorio, dependencias y ciclo de desarrollo.

## Módulos

__MODULES__

La selección queda registrada en `platform.config.json`.

## Scripts

- `pnpm typecheck`: comprueba los tipos sin emitir archivos.
- `pnpm build`: compila a `dist`.

## Dependencias

Los paquetes `@saint333/*` se publican en GitHub Packages. Las credenciales de lectura van en el
`.npmrc` de usuario, nunca en el repositorio.

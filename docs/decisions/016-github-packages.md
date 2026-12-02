# ADR 016: GitHub Packages como registry privado

- **Estado:** Aceptado
- **Fecha:** 2026-12-01
- **Sustituye a:** el pendiente "Registry privado" de AGENTS §17

## Decisión

Publicar los paquetes reutilizables en **GitHub Packages** con el scope `@saint333`, propietario de
la cuenta de GitHub autenticada (`gh auth status` → `saint333`). Los paquetes publicables son
`@saint333/design-system`, `@saint333/config-tailwind`, `@saint333/config-typescript`,
`@saint333/config-eslint`, `@saint333/ui`, `@saint333/layouts` y `@saint333/api-client`.

Configuración aplicada:

- `publishConfig` con `registry: "https://npm.pkg.github.com"` y `access: "restricted"` en cada
  paquete publicable.
- `.npmrc` en la raíz solo con el mapeo de scope; **no** contiene tokens (es un archivo versionado y
  `pnpm` ignora credenciales de un `.npmrc` de proyecto, con razón).
- CI: el trabajo `publish` se ejecuta en `push` a `main`, usa `changesets/action@v1` con
  `pnpm run version-packages` y `pnpm run release`, `setup-node` con
  `registry-url: https://npm.pkg.github.com` y `scope: "@saint333"`, permisos `contents: write`,
  `pull-requests: write` y `packages: write`, y `NODE_AUTH_TOKEN: ${{ secrets.GITHUB_TOKEN }}`.
- Ninguna credencial se guarda en Git. En local, la publicación exige un PAT classic con
  `write:packages`; el token de `gh` actual solo tiene `gist`, `read:org` y `repo`.

## Alternativas evaluadas

- **Cloudsmith Core (0 $, 500 MB / 1 GB):** no exige que el scope coincida con la cuenta, pero añade
  un servicio, una cuenta y tokens de entitlement que gestionar.
- **GitHub Packages:** 0 $ en el plan Free (500 MB de almacenamiento y 1 GB de transferencia al mes,
  compartidos con los artefactos de Actions), reutiliza `GITHUB_TOKEN` en CI y no añade proveedor.
- **npm privado:** de pago, descartado por presupuesto.
- **Verdaccio:** software libre, pero exige hosting propio.

## Motivo

Es la opción sin coste que menos infraestructura añade: la cuenta ya existe, CI autentica con
`GITHUB_TOKEN` sin secretos extra y el flujo de Changesets ya estaba configurado. La restricción de
scope se resolvió renombrando `@developer-platform/*` a `@saint333/*` en 60 archivos, en lugar de
crear una organización nueva.

## Consecuencias

- Cualquier instalación fuera del workspace necesita autenticación: en CI basta `GITHUB_TOKEN`; en
  local, un PAT classic con `read:packages` en el `.npmrc` de usuario (nunca en el repositorio).
- El scope queda ligado al propietario `saint333`. Cambiar de cuenta u organización obliga a otro
  renombrado y a un ADR nuevo.
- La cuota gratuita es pequeña: cada versión publicada permanece hasta borrarla. Hay que eliminar
  versiones antiguas y vigilar el consumo compartido con los artefactos de Actions.
- **Limitación conocida:** `ui`, `layouts` y `api-client` exportan TypeScript fuente
  (`exports` → `./src/index.ts`) y no tienen build con `dist` ni declaraciones. Sirven a proyectos
  Next.js que usen `transpilePackages`, pero no a un consumidor Node genérico ni a un `tsc` que no
  compile `node_modules`. Añadir un build publicable es el siguiente paso antes de considerar estos
  paquetes "estables".
- Los paquetes se publican como privados en GitHub Packages; la visibilidad se controla desde el
  repositorio, no con el campo `private` de npm.

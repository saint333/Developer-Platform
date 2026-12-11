# ADR 032 — Distribución del CLI durante la Fase 5

- **Estado:** Sustituido por ADR 038 (distribución pública)
- **Fecha:** 2026-12-08
- **Fase:** FASE 5 (distribución)
- **Relacionado:** ADR 017 (CLI y plantillas), ADR 028 (catálogo), ADR 029 (generador)

## Contexto

`@saint333/create-app` compone un proyecto a partir de fuentes del propio repositorio: el catálogo,
`apps/api/prisma/schema.prisma`, las migraciones, `apps/api/src` y `apps/web`, además de
`tooling/templates`. El paquete está marcado `private: true` y su `build` solo emite `dist`.
Publicarlo tal cual produciría un CLI que arranca pero no encuentra las fuentes que necesita.

La alternativa es empaquetar esas fuentes dentro del paquete o descargarlas de una versión del
repositorio. Ninguna de las dos se ha implementado ni verificado todavía.

## Decisión

Durante la Fase 5 el CLI se distribuye **desde el repositorio**, no como paquete instalable:

- Se ejecuta con `node tooling/cli/dist/index.js` tras `pnpm --filter @saint333/create-app build`.
- El paquete sigue `private: true`; no se publica en GitHub Packages ni se añade a Changesets.
- La raíz del repositorio se localiza subiendo desde `dist` y se valida que existan
  `apps/api/src/app.module.ts` y `tooling/templates`; si no, el CLI falla con un mensaje explícito.
- Los workspaces que consumen el catálogo lo hacen con `workspace:*`, sin depender de una versión
  publicada.

## Consecuencias

- Crear una aplicación exige clonar el repositorio de la plataforma y construir el CLI. Es el flujo
  verificado en Fase 4 y Fase 5.
- No hay ventana de versiones del CLI ni riesgo de que un usuario instale una versión que no
  corresponde a las fuentes.
- Publicar el CLI queda como trabajo posterior y requiere un ADR que decida cómo se empaquetan
  plantilla, catálogo, esquema, migraciones y código base, y cómo se verifican las aplicaciones
  generadas desde el paquete publicado.
- Las aplicaciones generadas siguen siendo independientes: no dependen del CLI en runtime.

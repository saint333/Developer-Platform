# ADR 030 — ESM normalizado en los paquetes publicados

- **Estado:** Aceptado
- **Fecha:** 2026-12-08
- **Fase:** FASE 5 (calidad y publicación)
- **Relacionado:** ADR 013 (paquetes publicados), ADR 016 (GitHub Packages), ADR 017 (CLI)

## Contexto

`@saint333/ui` y `@saint333/layouts` se publican compilados con `tsc`. El `dist` resultante
contenía imports relativos sin extensión (`./button`), válidos para un bundler pero no para Node
ESM, que exige el especificador completo. El síntoma aparecía al importar los paquetes desde Node
24, en Vitest sin `server.deps.inline` y en cualquier consumidor que ejecutara ESM directamente.

`api-client` ya emitía extensiones completas porque su código fuente las usa.

## Decisión

1. **Normalizar el artefacto, no el código fuente.** El `build` de `ui` y `layouts` ejecuta
   `scripts/fix-esm-imports.mjs dist` después de `tsc`. El script añade `.js` solo a
   especificadores relativos sin extensión, respeta `node:`, paquetes desnudos y `.css/.json`, es
   idempotente y falla si el destino no existe. No se editaron los imports del código fuente.
2. **Verificar la resolución real.** `scripts/check-esm.mjs` importa los tres paquetes del
   workspace y, con `--packed`, empaqueta cada uno con `pnpm pack`, lo extrae junto a sus
   dependencias y lo importa. El loader `scripts/css-stub-loader.mjs` convierte los `.css` en
   módulos vacíos porque `ui` importa `react-day-picker/style.css`; el check valida ESM, no estilos.
3. **Publicación como patch.** El change set `esm-dist-imports.md` marca `ui` y `layouts` como
   `patch`. La API pública (`exports`, nombres exportados) no cambia y las aplicaciones generadas
   con 0.1.1 siguen funcionando.
4. **Transición de Vitest.** Las apps generadas mantienen
   `server.deps.inline: ["@saint333/ui", "@saint333/layouts", "@saint333/api-client"]` hasta que
   `0.1.2` esté publicado; retirarlo antes rompería proyectos que instalan 0.1.1 del registry.
5. **Sin cambios en `publishConfig`.** Los paquetes siguen en GitHub Packages con scope
   `@saint333`; no se introduce otro registry ni una herramienta de build nueva.

## Alternativas descartadas

- **Añadir `.js` a los ~200 imports del código fuente:** mismo resultado, más ruido y riesgo de
  tocar archivos sin relación con el problema.
- **Publicar ESM sin extensión y exigir bundler al consumidor:** contradice el objetivo de que los
  paquetes funcionen en Node y obliga a cada consumidor a configurar `inline`.
- **Cambiar el `moduleResolution` de los consumidores:** no arregla la resolución en runtime.

## Consecuencias

- `pnpm run check:esm` se ejecuta en `verify` de CI sobre el workspace; `--packed` se ejecuta en la
  verificación local y en el job de paquetes cuando hay credenciales.
- Los `.tgz` publicados se pueden importar desde Node 24 y desde Vitest sin `inline` (pendiente de
  comprobar sobre la versión publicada, no solo sobre el artefacto local).
- El paso de normalización es parte del build: ejecutar `tsc` a mano produce un `dist` no publicable.

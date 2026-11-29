# ADR 008: Test runner del backend y del frontend

- **Estado:** Aceptada
- **Fecha:** 2026-11-29
- **Fase:** FASE 1 (decisión). La implementación de tests llega en FASE 3.

## Decisión

- **Backend (`apps/api`): Jest**, con `ts-jest` cuando se añadan los primeros tests.
- **Frontend (`apps/web`): Vitest + React Testing Library**, según AGENTS.md sección 12.

## Alternativas consideradas

- **Vitest en el backend:** válido, pero los decoradores de NestJS requieren transformar con SWC
  (`unplugin-swc`), lo que añade una dependencia y configuración extra.
- **Jest en el frontend:** posible, pero el stack ya fija Vitest para el frontend.

## Motivación

- Jest es el test runner documentado oficialmente por NestJS: la configuración de decoradores y
  metadatos funciona sin transformaciones adicionales.
- Se mantiene una sola herramienta por capa en vez de unificar a costa de configuración frágil.

## Consecuencias

- `apps/api` no tiene todavía script `test`; se añadirá con los primeros tests (FASE 3).
- Hasta entonces, `pnpm run test` no ejecuta pruebas de la API ni de la web. No se usan scripts
  de sustitución que devuelvan éxito sin probar nada.

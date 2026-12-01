# ADR 005: Versionado con Changesets y Semantic Versioning

- **Estado:** Aceptado
- **Fecha:** 2026-11-29

## Decisión

Los paquetes compartidos usan Semantic Versioning (`MAJOR.MINOR.PATCH`) y se versionan con Changesets. Durante el desarrollo inicial se usan versiones `0.x`. Los paquetes estables se publican en un registry privado compatible con npm. Los proyectos generados fijan versiones explícitas y no se actualizan automáticamente.

## Alternativas evaluadas

- **Versionado único de todo el monorepo:** simple, pero obliga a publicar cambios no relacionados.
- **Semantic-release:** automatiza sin revisión humana; Changesets permite revisar changelogs antes de publicar.
- **Dependencias con rangos flotantes (`^`) en proyectos:** actualizan sin prueba y pueden romper clientes.

## Motivo

Changesets permite versiones independientes por paquete y changelogs revisables. Las versiones explícitas en proyectos garantizan que cada actualización se pruebe antes de aplicarse.

## Consecuencias

- Cada cambio en un paquete compartido incluye un changeset.
- No se publican paquetes innecesarios.
- Changesets está configurado desde FASE 5 (ADR 013); el registry concreto sigue pendiente y la
  publicación no se ejecuta hasta decidirlo.

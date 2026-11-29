# ADR 001: Monorepo con pnpm Workspaces y Turborepo

- **Estado:** Aceptado
- **Fecha:** 2026-11-29

## Decisión

Desarrollar la plataforma en un único monorepo con pnpm Workspaces para la gestión de paquetes y Turborepo para la orquestación de tareas y caché.

## Alternativas evaluadas

- **Repositorios separados por paquete:** aislamiento máximo, pero coordinación de versiones y cambios transversales costosa.
- **Nx:** completo, pero más configuración y conceptos que Turborepo para el alcance actual.
- **npm o yarn workspaces sin orquestador:** más simple, pero sin caché de tareas ni grafo de dependencias para pipelines.

## Motivo

pnpm evita duplicar dependencias con su almacén de contenido y resuelve bien los `workspace:*`. Turborepo añade caché y ejecución ordenada por el grafo con poca configuración.

## Consecuencias

- Los cambios transversales (UI, contratos, API) se hacen en un único commit.
- Todas las tareas se ejecutan con comandos de Turborepo, por lo que las tareas deben declararse en `turbo.json`.
- Los proyectos generados deben salir del monorepo (ver ADR 005 y FASE 6), sin enlaces simbólicos.

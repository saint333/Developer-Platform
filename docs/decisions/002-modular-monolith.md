# ADR 002: Monolito modular en el backend

- **Estado:** Aceptado
- **Fecha:** 2026-11-29

## Decisión

El backend es una única aplicación NestJS organizada en módulos con límites de dependencia explícitos. Cada módulo expone una API pública mediante `index.ts`.

## Alternativas evaluadas

- **Microservicios:** escalado independiente, pero coste operativo alto (red, despliegue, trazabilidad) sin necesidad demostrada.
- **Monolito sin módulos:** rápido al inicio, pero las dependencias se degradan al crecer.

## Motivo

Los proyectos son de tamaño pequeño y mediano y cada cliente tiene su propio despliegue. Un monolito modular ofrece límites claros con un único proceso y una única base de datos por aplicación.

## Consecuencias

- Los módulos no acceden a tablas de otros módulos; se comunican mediante servicios públicos o eventos internos.
- Se documenta la lista de dependencias permitidas entre módulos (ver `DEVELOPER-PLATFORM-ARCHITECTURE.md` §6).
- Si un módulo necesita escalar de forma independiente, se extraerá en un ADR nuevo con una necesidad concreta. No antes.
- Colas, Redis y eventos distribuidos quedan fuera de alcance hasta que exista esa necesidad.

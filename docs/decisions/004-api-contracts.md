# ADR 004: Contratos de API con REST y OpenAPI

- **Estado:** Aceptado
- **Fecha:** 2026-11-29

## Decisión

La comunicación entre Next.js y NestJS usa REST. NestJS genera la especificación OpenAPI con Swagger, y `packages/api-client` genera el cliente TypeScript a partir de ella. Los tipos de React no provienen de entidades Prisma. La generación se implementó en FASE 5 (ADR 013) con `openapi-typescript` y `openapi-fetch`.

## Alternativas evaluadas

- **tRPC:** tipado directo excelente, pero acopla frontend y backend en TypeScript y dificulta consumo desde otros clientes.
- **GraphQL:** flexible, pero añade complejidad (esquemas, resolvers, N+1) sin un caso de uso que lo justifique.
- **Tipos escritos a mano:** duplican contratos y generan divergencias.

## Motivo

REST con OpenAPI es un contrato neutral, documentable y consumible por cualquier cliente. La generación evita duplicar tipos.

## Consecuencias

- Los DTOs de entrada y salida son explícitos y están documentados con Swagger.
- Errores con una estructura única.
- La generación del cliente está implementada en FASE 5 con `openapi-typescript` y `openapi-fetch`
  (ADR 013).
- El contrato y el cliente generados se versionan; CI comprueba que no diverjan del backend.

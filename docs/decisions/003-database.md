# ADR 003: PostgreSQL con Prisma y una base de datos por aplicación

- **Estado:** Aceptado
- **Fecha:** 2026-11-29

## Decisión

Usar PostgreSQL como motor y Prisma ORM como capa de acceso a datos. Cada aplicación generada tiene su propio esquema, migraciones y base de datos. No se usa una base de datos compartida entre clientes.

## Alternativas evaluadas

- **Base compartida multi-cliente:** menos infraestructura, pero acopla clientes, complica backups y restauraciones, y aumenta el riesgo de fuga de datos.
- **TypeORM o Drizzle:** válidos, pero el plan maestro fija Prisma y no hay motivo técnico para cambiarlo.
- **MySQL:** sin ventaja para el caso de uso; PostgreSQL ofrece transacciones robustas, restricciones y RLS si fuera necesario en el futuro.

## Motivo

El aislamiento por cliente simplifica backups, restauración, seguridad y despliegue independiente. PostgreSQL cubre transacciones, restricciones e índices que el inventario necesita.

## Consecuencias

- Schema en `apps/api/prisma/schema.prisma`; migraciones versionadas; no se editan migraciones aplicadas.
- Las operaciones críticas (inventario, ventas) son transaccionales y controlan concurrencia.
- Las reglas de negocio no dependen de Prisma (ver `AGENTS.md` §8).
- Versión concreta de Prisma y del adaptador se fijarán en FASE 1, tras verificar compatibilidad.

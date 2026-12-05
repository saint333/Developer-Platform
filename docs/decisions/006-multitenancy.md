# ADR 006: Multiempresa diferida

- **Estado:** Superado por [ADR 026](026-multiempresa.md) (la multiempresa se implementa en la Fase 2)
- **Fecha:** 2026-11-29

## Decisión

La primera versión funciona para una sola empresa por aplicación. El modelo de datos incluye conceptos de organización y sucursal, pero **no se implementa aislamiento multi-tenant** hasta que exista un SaaS concreto que lo requiera. Ese aislamiento se decidirá en un ADR nuevo.

Conceptos que se mantienen separados:

- **Usuario:** identidad que inicia sesión.
- **Organización:** empresa o tenant.
- **Miembro de organización:** relación entre usuario y organización, con roles.
- **Sucursal:** ubicación operativa dentro de una organización.
- **Almacén:** lugar físico donde se guarda stock.

## Alternativas evaluadas

- **Multi-tenant desde el inicio (esquema compartido con `organization_id`):** complejidad alta sin necesidad actual.
- **Base por tenant:** aislamiento fuerte, pero migraciones y operación costosas para muchos clientes.
- **PostgreSQL Row-Level Security:** candidato válido para el futuro; se evaluará con el ADR correspondiente.

## Motivo

Cada cliente recibe una aplicación independiente con su propia base de datos, por lo que el aislamiento ya está resuelto a nivel de despliegue. Diferir el multi-tenant evita complejidad sin beneficio actual.

## Consecuencias

- Los datos de organización no se usan como filtro de seguridad en la primera versión.
- Cuando se implemente un SaaS, nunca se confiará solo en filtros enviados desde el frontend.
- Si se usa RLS, se documentará su configuración y sus pruebas en un ADR propio.

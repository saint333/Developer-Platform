# ADR 028 — Contrato y manifiestos de módulos

- **Estado:** aceptado
- **Fecha:** 2026-12-08
- **Relacionado:** ADR 002 (monolito modular), ADR 017 (CLI generador), ADR 026 (multiempresa)

## Contexto

Los módulos existen como carpetas en `apps/api/src/modules`, features en `apps/web/features` y modelos en un único `schema.prisma`. Nada declara, de forma legible por una herramienta:

- qué dependencias tiene un módulo;
- qué permisos, rutas, modelos o migraciones le pertenecen;
- si necesita contexto de organización;
- qué versión y compatibilidad tiene.

El CLI resolvía esto con un catálogo propio (`tooling/cli/src/modules.ts`) que se había desviado de la realidad: incluía `units`, `movements` y `transfers`, que no existen como código, y desconocía `auth`, `files`, `health`, `notifications`, `audit`, `permissions` y `reports`. Tampoco había versiones, incompatibilidades ni forma de validar una composición más allá de comprobar que faltaban dependencias.

La Fase 3 pide que cualquier herramienta (hoy el CLI, mañana el generador) pueda conocer la composición de una aplicación leyendo manifiestos, sin interpretar cada módulo a mano.

## Decisión

1. **Un contrato TypeScript validado con Zod** en un paquete privado, `@saint333/module-catalog` (`tooling/module-catalog`). Es la única definición del formato; los manifiestos se escriben con `defineModule` y se validan al importar el catálogo.
2. **Un manifiesto por módulo** en `tooling/module-catalog/src/manifests/`. Cada uno declara metadatos, dependencias (obligatorias, opcionales, incompatibles y rangos de versión), artefactos de backend, frontend, base de datos, seguridad y tenancy, configuración y calidad. Los manifiestos describen artefactos y requisitos, **no** lógica de negocio.
3. **Catálogo central** que reúne los 19 módulos reales. `core` deja de ser un módulo inventado y pasa a ser un **preset** que se expande a los módulos del núcleo y transversales. El CLI consume este catálogo y ya no mantiene el suyo.
4. **Resolver determinista** que añade dependencias obligatorias y transitivas, explica quién las exige, comprueba versiones e incompatibilidades y devuelve el orden de composición.
5. **Reglas de tenancy en la validación:** todo módulo de categoría `business` debe declarar `organizationContext: required` e `isolation: organization`, y exigir autenticación. Todos los manifiestos declaran los modos `single`/`multi` admitidos; el resolver rechaza una composición si alguno no admite el modo seleccionado. No se puede añadir un módulo de negocio sin aislamiento.
6. **Verificación contra el repositorio:** las pruebas del catálogo comprueban que los módulos declarados coinciden con los directorios reales y que las rutas, migraciones, tests y documentación declaradas existen.

## Alternativas descartadas

- **Manifiestos JSON con JSON Schema:** validables, pero sin tipos compartidos ni autocompletado; el contrato se escribiría dos veces (esquema y tipos). Descartada.
- **Un único archivo TypeScript con todos los manifiestos:** una sola fuente de verdad, pero 19 manifiestos en un archivo se vuelven difíciles de mantener y de revisar. La fuente sigue siendo única (el paquete), solo se reparte por módulo.
- **Generar los manifiestos por reflexión del código NestJS/Prisma:** frágil (decoradores, imports, esquema único) y no cubre frontend ni permisos. Descartada.
- **Registro de plugins en runtime:** prohibido por las restricciones de la fase; la generación es estática.
- **Mantener el catálogo del CLI y validarlo contra el nuevo:** dos fuentes que se desincronizan, exactamente el problema actual.

## Consecuencias

- Añadir un módulo exige su manifiesto; las pruebas de integridad fallan si una ruta, migración o test declarado no existe.
- El CLI ya no acepta `units`, `movements` ni `transfers`. `--modules=core` sigue funcionando, pero se expande a módulos reales y el `platform.config.json` generado los enumera.
- Las dependencias que faltan ya no son un error: el resolver las añade y el CLI explica cuáles y por qué.
- El contrato permite versionar módulos (`0.x`) y declarar incompatibilidades, aunque hoy no haya ninguna incompatibilidad real declarada.
- `platform.config.json` registra `tenancyMode`; se acepta `multi` como valor predeterminado en configuraciones heredadas que todavía no lo incluyan.
- El paquete es privado: no se publica y no afecta al runtime de las aplicaciones generadas.
- La Fase 4 puede leer el catálogo para generar código sin volver a interpretar cada módulo, pero la generación completa no forma parte de esta decisión.

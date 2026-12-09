# ADR 031 — Grupo de identidad y cierre de modelos en las composiciones

- **Estado:** Aceptado
- **Fecha:** 2026-12-08
- **Fase:** FASE 5 (calidad y composición)
- **Relacionado:** ADR 028 (catálogo), ADR 029 (generador), ADR 026 (multiempresa)

## Contexto

Las dependencias de los manifiestos son direccionales y describen código importado. El esquema
Prisma impone, además, un cierre de modelos: `UserRole` tiene una FK obligatoria a `Role`, `Session`
a `User`, `OrganizationMember` a `User` y `Organization`, etc. Por eso selecciones válidas como
`--modules=users` o `--modules=sales` sin `core` fallaban en la composición del esquema aunque el
catálogo las considerara correctas. La inyección ad hoc de `auth` en el CLI solo cubría un caso.

## Decisión

1. **Grupos de composición en el contrato.** `CompositionGroup` declara `id`, `label`, `modules` y
   un `trigger` (`authentication`). `IDENTITY_MODULE_IDS` y `COMPOSITION_GROUPS` viven en
   `tooling/module-catalog/src/catalog.ts`; no hay una segunda lista en el CLI.
2. **Expansión antes de las dependencias.** `resolveComposition` recibe los grupos y, si algún
   módulo de la selección exige autenticación, añade los módulos de identidad que falten antes de
   recorrer dependencias. Cada añadido registra su motivo (`requiredBy`). El plan conserva
   `selection` (lo pedido, con presets) además de `requested` (presets expandidos).
3. **Un solo mecanismo.** Se elimina la inyección de `auth` en `tooling/cli/src/modules.ts`; el CLI
   solo pasa `COMPOSITION_GROUPS`. `--plan`, `--preview`, `--validate-config` y la generación usan
   el mismo resolver y, por tanto, el mismo resultado.
4. **Verificación estática de manifiestos.** `verifyManifests` comprueba, antes de generar:
   - que los modelos declarados existen en `schema.prisma`;
   - que cada FK obligatoria entre modelos tiene su modelo destino en el cierre (con grupos);
   - que las relaciones `A → B` existen y son coherentes con la FK;
   - que los nombres de controllers, servicios, DTOs y componentes aparecen en los archivos
     declarados del módulo.
   Los desajustes se corrigen en los manifiestos, no relajando el esquema.
5. **Los grupos no son dependencias.** No se convierten en `dependencies.required` porque no
   expresan un import: expresan una condición del modelo de datos. Mezclarlas habría creado ciclos
   (`roles → users → roles`) que el orden topológico no puede resolver.

## Consecuencias

- `--modules=users` resuelve seis módulos (`audit`, `organizations`, `permissions`, `users`,
  `roles`, `auth`) y genera un proyecto válido; `--modules=sales` resuelve su cierre completo.
- Las composiciones que ya incluían identidad no cambian: el grupo solo añade lo que falta.
- Añadir una FK obligatoria nueva rompe una prueba con el módulo y el campo implicados.
- Renombrar un controller, servicio o componente declarado rompe una prueba antes de generar.
- El esquema real sigue siendo la fuente de verdad; el catálogo solo declara qué usa cada módulo.

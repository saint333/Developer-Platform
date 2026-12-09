# Composiciones y verificación

Las composiciones se resuelven con `@saint333/module-catalog`: presets, dependencias obligatorias,
grupo de identidad (ADR 031), versiones y orden topológico. El CLI y la validación de configuración
usan el mismo resolver.

## Composiciones de referencia

| Nombre | Selección | Módulos resueltos |
|---|---|---|
| Core | `core` | 9 |
| Catálogo | `core,products` | 11 |
| Inventario | `core,inventory` | 13 |
| Clientes y proveedores | `core,customers,suppliers` | 11 |
| Compras | `core,purchases,suppliers` | 15 |
| Completa | los 19 módulos del catálogo | 19 |

Los recuentos son exactos y están cubiertos por la matriz Tier 1
(`tooling/cli/src/generate.matrix.test.ts`). Añadir una dependencia a un manifiesto cambia el
recuento y rompe la prueba: es intencionado.

## Niveles de verificación

- **Tier 1 (cada PR):** matriz en memoria de seis composiciones válidas y seis entradas inválidas.
  No escribe proyectos.
- **Tier 2 (cada PR):** `core,products` y `core,inventory` se generan, instalan desde `.tgz` locales,
  migran contra PostgreSQL 17, siembran, pasan typecheck, pruebas y build, arrancan y responden
  `GET /health`, login y organizaciones. Lo ejecuta el job `generated-app` con
  `scripts/verify-generated-app.sh`.
- **Tier 3 (programado):** `.github/workflows/compositions.yml` recorre core en `single`,
  productos, inventario y la composición completa. La composición completa ejecuta además la
  integración en una base dedicada (`RUN_INTEGRATION=1`).

```bash
# Local: PostgreSQL accesible y paquetes construidos
DATABASE_URL='postgresql://...' bash scripts/verify-generated-app.sh productos core,products
```

## Casos inválidos cubiertos

- Módulo desconocido (`clinical`) y formato inválido (`Core`).
- Composición sin tablas ni migraciones (`health`).
- Plantilla inexistente y nombre reservado (`con`).
- Destino con contenido o que es un archivo.

Todos fallan antes de publicar el proyecto y el CLI devuelve un código distinto de `0`. CI incluye
un negativo explícito: la composición inválida no debe dejar directorio.

## Deriva entre catálogo y repositorio

`verifyManifests` (ADR 031) se ejecuta antes de componer y comprueba modelos, FKs obligatorias,
relaciones `A → B` y nombres de controllers, servicios, DTOs y componentes. Vive en
`@saint333/module-catalog` y se prueba tanto con el catálogo real como con casos sintéticos.

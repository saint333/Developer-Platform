# ADR 018: FASE 7, validación con dos aplicaciones reales

Estado: Aceptado

## Contexto

El plan maestro (FASE 7) exige crear dos aplicaciones de prueba con conjuntos de módulos distintos para comprobar que la arquitectura permite apps diferentes sin forzar reglas de negocio incompatibles:

- **Aplicación A, tienda de ropa:** Core, Usuarios, Permisos, Productos, Variantes, Clientes, Proveedores, Inventario, Compras, Ventas y Reportes.
- **Aplicación B, almacén de fábrica:** Core, Usuarios, Permisos, Productos, Unidades de medida, Almacenes, Inventario, Movimientos, Transferencias, Proveedores, Compras y Reportes.

El Design System completo (tokens, temas, componentes, layouts y Storybook) se entregó en FASE 2 y no se reimplementa aquí.

## Decisión

Las dos aplicaciones se generan con `@saint333/create-app` (ADR 017) a partir de la plantilla `app`, con los módulos del plan maestro. Se verifican instalando dependencias reales desde GitHub Packages (ADR 016), typecheck y build. No se añade código de negocio a las apps ni se crean carpetas de aplicación dentro del monorepo: son proyectos independientes generados en un directorio temporal, como exige la sección de independencia del AGENTS.md.

### Ajuste de módulos

La aplicación A necesita `warehouses` además de `inventory`, porque el catálogo (ADR 017) exige almacenes para el inventario. El listado del plan no lo menciona. Se mantiene la dependencia del catálogo y no se relaja la validación: el inventario sin almacenes no tiene sentido de negocio.

### Corrección del instalador en Windows

`pnpm install` lanzado con `execFileSync` no resolvía `pnpm.cmd` en Windows, así que la generación con instalación fallaba. El instalador usa ahora `shell` solo en Windows. No se añade ninguna dependencia.

## Verificación

- Ambas apps se generan, con `platform.config.json` correcto.
- `pnpm install` termina sin error en las dos.
- `typecheck` y `build` pasan en las dos, con imports reales de `@saint333/ui`, `@saint333/layouts` y `@saint333/api-client` (archivos `.tsx`).
- Las pruebas del CLI (18) y su lint y typecheck pasan tras la corrección.

## Consecuencias

- La plantilla `app` sigue siendo un esqueleto mínimo: no incluye todavía componentes de los paquetes. Las apps de validación añaden ese código solo para comprobar los contratos. Enriquecer la plantilla queda para una fase posterior, si se decide.
- Los módulos de negocio no están implementados en el backend. FASE 7 valida la configuración y el consumo de paquetes, no la lógica de negocio de cada módulo.
- Las apps generadas no se publican ni se despliegan.

## Adenda de cierre (2026-12-10)

Esta fase sigue **completada** tal como se registró: no se renombra, no se reabre y sus criterios no
cambian. El cierre formal de la Fase 6 (`docs/audits/2026-12-cierre-formal-fase-6.md`) solo deja
constancia de que **no hay una fase siguiente definida**: cualquier incremento posterior debe tener
nombre y alcance propios, y reabrir esta fase o reutilizar su nombre exige un ADR nuevo con criterios
de aceptación actualizados. Esta adenda no inicia ningún trabajo nuevo.

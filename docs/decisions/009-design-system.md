# ADR 009: Design System, tokens y Storybook

- **Estado:** Aceptada
- **Fecha:** 2026-11-29
- **Fase:** FASE 2

## Contexto

La FASE 2 debe entregar un Design System modular y reutilizable que compartan todas las
aplicaciones generadas. AGENTS.md §7 fija cuatro niveles (tokens, primitivas, compuestos y
layouts), temas Light/Dark/System y la prohibición de colores literales en los componentes.

## Decisión

### Paquetes

| Paquete | Responsabilidad |
|---|---|
| `packages/design-system` | Tokens semánticos en CSS (`tokens.css`) y temas |
| `packages/config-tailwind` | Mapea tokens a utilidades Tailwind 4 (`@theme inline`) |
| `packages/ui` | Primitivas Radix, compuestos, tema y gráficos |
| `packages/layouts` | `DashboardLayout`, `SettingsLayout`, `AuthLayout`, `Sidebar`, `Navbar` |

- Los temas se aplican con `data-theme="light|dark"` en `<html>`; `system` no fija atributo y
  deja que `prefers-color-scheme` resuelva los tokens. Por eso `ThemeToggle` decide su icono con
  `resolvedTheme` del contexto y no con variantes CSS `dark:`, que no se activarían en `system`.
- Las primitivas Radix se escriben a mano (sin CLI de shadcn) para evitar archivos duplicados y
  controlar las variantes con `cva`.
- `Sheet` con `side="bottom"` cubre el patrón Drawer: no se crea un componente aparte.
- `DashboardLayout` cubre también el caso de administración; no se crea un `AdminLayout`
  duplicado.
- `FormField` es presentacional: clona el control hijo para inyectar `id`, `aria-describedby` y
  `aria-invalid`. No acopla React Hook Form al paquete.
- `DataTable` recibe `columns` y `data`; paginación, búsqueda y filtros se componen fuera.
  Para casos de servidor admite, todo controlado por el consumidor: selección de filas
  (`selection`), orden (`sorting`, `onSortingChange`, `manualSorting`) y visibilidad de columnas
  (`columnVisibility`, `onColumnVisibilityChange`). Las acciones masivas se componen fuera con
  `selection.selectedIds`.
- Los gráficos usan Recharts con colores tomados de variables CSS del tema. Incluyen
  `LineChart`, `AreaChart`, `BarChart`, `PieChart` y `DonutChart`; todos aceptan `showLegend` y
  `emptyMessage` y muestran un estado vacío accesible (`role="status"`) sin datos.

### Storybook

Un único Storybook en la raíz del monorepo (`.storybook/`) consume las historias colocadas en
`packages/ui` y `packages/layouts`. Se evita un Storybook por paquete porque `layouts` depende de
`ui` y un Storybook dentro de `ui` que importara `layouts` crearía una dependencia circular.

La cobertura incluye fundamentos (colores, radios, sombras, tipografía, espaciado, movimiento y
modos de tema), primitivas (formularios, feedback, overlays, navegación) y compuestos (controles de
búsqueda y filtros, paginación, selector de rango, carga de archivos, tablas, estados, gráficos y
tarjetas). Las historias se agrupan por nivel para mantener el catálogo navegable.

## Alternativas consideradas

- **CLI de shadcn/ui:** genera archivos por componente y dificulta mantener una sola fuente de
  variantes; se descartó a favor de primitivas propias sobre Radix.
- **Storybook por paquete:** más aislamiento, pero duplica configuración y provoca el ciclo
  `ui → layouts → ui`.
- **Estilos con colores literales:** incumple AGENTS.md §5 y rompe el cambio de tema.

## Consecuencias

- Cambiar la paleta de una aplicación es redefinir tokens, sin tocar componentes.
- `apps/web` importa `@developer-platform/ui/styles.css` y envuelve la app en `ThemeProvider`.
- Los layouts usan `<a>` por defecto y aceptan `renderLink` para inyectar el `Link` del framework.
- `packages/validation` (Zod + React Hook Form) se pospone a la FASE 3, cuando existan formularios
  de negocio que lo consuman.

# ADR 017: Generador de proyectos (FASE 6)

- **Estado:** Aceptado
- **Fecha:** 2026-12-02

## Decisión

El generador vive en `tooling/cli` (`@saint333/create-app`) y usa plantillas en
`tooling/templates/<plantilla>`. Crea un proyecto nuevo copiando la plantilla, sustituyendo los
marcadores y fijando las versiones publicadas de `@saint333/*` (ADR 005 y ADR 016). Se inicializa un
repositorio Git con un commit inicial y se instalan dependencias con pnpm. Ambos pasos se desactivan
con `--no-git` y `--no-install`.

Interfaz:

```bash
create-saint333-app <nombre-del-proyecto> [--template=app] [--modules=core,users] [--no-git] [--no-install]
```

Decisiones concretas:

- **Sin dependencias de runtime.** El CLI usa `node:util` (`parseArgs`), `node:fs` y
  `node:child_process`. Node 20.19+ basta.
- **Versiones fijas.** Los proyectos generados declaran versiones exactas (`0.1.1`, `0.2.0`). No se
  usa `workspace:*` ni rangos, porque el proyecto generado es independiente del monorepo (AGENTS §1).
- **Validación del nombre.** Solo minúsculas, números y guiones; sin rutas ni espacios.
- **El destino debe estar vacío o no existir.** El generador no sobrescribe nada.
- **Selección de plantilla.** `--template=<nombre>` resuelve un directorio dentro de
  `tooling/templates/`. El nombre se valida contra `^[a-z][a-z0-9-]*$` para no escapar del árbol de
  plantillas, y la plantilla debe existir antes de crear el proyecto. Hoy solo hay `app`.
- **Plantilla base mínima.** La plantilla `tooling/templates/app` no copia componentes del Design
  System. Depende de los paquetes publicados desde GitHub Packages e incluye un `README.md`
  (documenta el nombre y los módulos elegidos) y un `.gitignore` (`node_modules/`, `dist/`), porque
  el repositorio Git se inicializa antes de instalar dependencias.
- **Soporte de TSX.** El `tsconfig` de la plantilla incluye `src/**/*.ts` y `src/**/*.tsx`, con
  `jsx: react-jsx`. Declara `react` y `react-dom` como dependencias, y `@types/react` y
  `@types/react-dom` como dependencias de desarrollo, porque `@saint333/ui` y `@saint333/layouts`
  son componentes React y se consumen desde esos mismos proyectos.
- **Catálogo de módulos y validación de dependencias.** `tooling/cli/src/modules.ts` declara los
  módulos seleccionables con sus dependencias (`core` es la base; `roles` requiere `permissions`;
  `inventory` requiere `products` y `warehouses`; `sales` requiere `customers`, `products` e
  `inventory`, etc.). `--modules=a,b` acepta una lista separada por comas, sin duplicados y con
  formato `^[a-z][a-z0-9]*$`. La validación rechaza módulos desconocidos e informa de todas las
  dependencias que faltan, incluidas las transitivas, antes de crear ningún archivo. Por defecto se
  genera con `core`.
- **La selección de módulos es configuración, no código.** El generador escribe
  `platform.config.json` con `{ name, template, modules }`, donde `modules` es la selección resuelta
  en el orden del catálogo. Los módulos de negocio de FASE 4 viven en `apps/api` y no están
  empaquetados, así que el generador todavía no copia su código: registra lo que la aplicación debe
  incluir cuando exista el paquete de módulos. Esto evita duplicar código sin empaquetar y deja el
  contrato de configuración listo para las fases siguientes.

## Alternativas evaluadas

- **Copiar el monorepo entero y podarlo.** Descartado: arrastra código y dependencias que no
  pertenecen a la aplicación generada.
- **Plantillas con un motor (Handlebars, EJS).** Descartado: una sustitución de marcadores basta y
  no añade dependencias.
- **Generador con `commander` o `inquirer`.** Descartado: `parseArgs` cubre las opciones necesarias;
  la selección por flags permite automatizar el generador en CI y en scripts.
- **Generar el código de los módulos seleccionados.** Descartado por ahora: los módulos no son
  paquetes reutilizables (AGENTS §4) y copiarlos crearía dos copias divergentes.

## Motivo

Cumple FASE 6 (plan maestro): crear proyectos independientes, con versiones explícitas, plantilla y
módulos seleccionables, dependencias validadas y sin dependencias nuevas. Mantener la plantilla
mínima evita duplicar componentes entre el monorepo y los proyectos generados.

## Consecuencias

- Las apps generadas requieren acceso de lectura a GitHub Packages (`read:packages`); las
  credenciales van en el `.npmrc` del usuario, nunca en el repositorio ni en el proyecto generado.
- Las versiones fijadas deben actualizarse después de cada publicación. `@saint333/layouts@0.1.0`
  se publicó antes de exponer `./styles.css`; desde `0.1.1` ese punto de entrada resuelve en el
  registry, y el CLI fija `ui` y `layouts` en `0.1.1` y `api-client` en `0.2.0`.
- Añadir un módulo o una dependencia entre módulos exige editar el catálogo y una prueba; el
  catálogo es la única fuente de verdad para la validación.
- `platform.config.json` es el contrato entre el generador y el futuro paquete de módulos. Cambiar su
  forma requiere un ADR nuevo.
- Ampliar plantillas significa añadir un directorio en `tooling/templates/`; `--template` ya lo
  resuelve sin cambios en el CLI.

## Verificación

- `pnpm --filter @saint333/create-app run lint|typecheck|build`: en verde.
- `pnpm --filter @saint333/create-app run test`: 18 pruebas en 2 archivos (validación de nombre,
  copia, versiones fijas, módulos desconocidos, dependencias directas y transitivas, plantilla
  inexistente y plantilla real).
- Generadas dos aplicaciones con perfiles distintos (`tienda` y `almacen`, 12 módulos cada una) con
  `--no-install`; `platform.config.json` y `README.md` reflejan la selección resuelta.
- En `tienda`: instalación real desde GitHub Packages (118 entradas en el lockfile), typecheck y
  build en verde, y `node_modules/` y `dist/` fuera de Git.
- Errores comprobados de extremo a extremo: sin nombre, plantilla inexistente, módulo desconocido y
  dependencias ausentes (código de salida 1 y mensaje en `stderr`, sin crear el directorio).

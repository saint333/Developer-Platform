# ADR 017: Generador de proyectos (FASE 6)

- **Estado:** Aceptado
- **Fecha:** 2026-12-02

## Decisión

El generador vive en `tooling/cli` (`@saint333/create-app`) y usa plantillas en `tooling/templates/`.
Crea un proyecto nuevo copiando la plantilla, sustituyendo `__PROJECT_NAME__` y fijando las
versiones publicadas de `@saint333/*` (ADR 005 y ADR 016). Se inicializa un repositorio Git con un
commit inicial y se instalan dependencias con pnpm. Ambos pasos se desactivan con `--no-git` y
`--no-install`.

Decisiones concretas:

- **Sin dependencias de runtime.** El CLI usa `node:util` (`parseArgs`), `node:fs` y
  `node:child_process`. Node 20.19+ basta.
- **Versiones fijas.** Los proyectos generados declaran versiones exactas (`0.1.0`, `0.2.0`). No se
  usa `workspace:*` ni rangos, porque el proyecto generado es independiente del monorepo (AGENTS §1).
- **Validación del nombre.** Solo minúsculas, números y guiones; sin rutas ni espacios.
- **El destino debe estar vacío o no existir.** El generador no sobrescribe nada.
- **Plantilla base mínima.** La plantilla `tooling/templates/app` no copia componentes del Design
  System. Depende de los paquetes publicados. Los módulos de negocio seleccionables quedan fuera de
  esta versión.

## Alternativas evaluadas

- **Copiar el monorepo entero y podarlo.** Descartado: arrastra código y dependencias que no
  pertenecen a la aplicación generada.
- **Plantillas con un motor (Handlebars, EJS).** Descartado: una sustitución de marcadores basta y
  no añade dependencias.
- **Generador con `commander` o `inquirer`.** Descartado: `parseArgs` cubre las opciones necesarias.

## Motivo

Cumple FASE 6 (plan maestro): crear proyectos independientes, con versiones explícitas y sin
dependencias nuevas. Mantener la plantilla mínima evita duplicar componentes entre el monorepo y los
proyectos generados.

## Consecuencias

- Las apps generadas no pueden instalarse hasta que los paquetes `@saint333/*` sean accesibles en
  GitHub Packages. La verificación de instalación real requiere un token `read:packages`.
- La validación de FASE 6 compila las apps generadas (typecheck y build). Sin registry accesible, no
  se prueban importaciones reales de `@saint333/*`.
- Los módulos seleccionables y la validación de dependencias entre módulos quedan pendientes de una
  decisión posterior dentro de FASE 6, no implementados en esta versión.

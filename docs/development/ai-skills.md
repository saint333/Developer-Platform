# Skills de IA en el proyecto

Documento operativo de la política de skills definida en `AGENTS.md` (sección 18). Las reglas viven en `AGENTS.md`; este archivo explica cómo funcionan, cómo verificarlas y cómo resolver problemas.

## 1. Skills instaladas

Las skills locales están en `.agents/skills/`. Cada una es un directorio cuyo nombre coincide con el `name:` de su `SKILL.md`. Hay 29 y todas verifican `name:` = directorio.

| Origen | Skills |
|---|---|
| `addyosmani/agent-skills` (26, con entrada en `skills-lock.json`) | `accessibility-engineering`, `api-and-interface-design`, `browser-testing-with-devtools`, `ci-cd-and-automation`, `code-review-and-quality`, `code-simplification`, `constraint-driven-development`, `context-engineering`, `debugging-and-error-recovery`, `deprecation-and-migration`, `documentation-and-adrs`, `doubt-driven-development`, `frontend-ui-engineering`, `git-workflow-and-versioning`, `idea-refine`, `incremental-implementation`, `interview-me`, `observability-and-instrumentation`, `performance-optimization`, `planning-and-task-breakdown`, `security-and-hardening`, `shipping-and-launch`, `source-driven-development`, `spec-driven-development`, `test-driven-development`, `using-agent-skills` |
| `Nutlope/hallmark` (con entrada en `skills-lock.json`) | `hallmark`: diseño de sitios y páginas nuevas con aspecto diseñado, no genérico |
| `wheresryan22/anatomy` (con entrada en `skills-lock.json`) | `anatomy`: figuras SVG isométricas interactivas para explicar sistemas y componentes |
| Sin entrada en `skills-lock.json` | `impeccable`: diseño, crítica, auditoría y pulido de interfaces |

La correspondencia entre tareas y skills está en `AGENTS.md` 18.B (diseño) y 18.G (ingeniería). No se copia aquí.

Las skills `ponytail`, `ponytail-review`, `ponytail-audit`, `ponytail-debt`, `ponytail-gain` y `ponytail-help` **no están en el proyecto**. Están instaladas de forma global en `C:\Users\SAINT\.agents\skills\`, con `name:` coincidente con su directorio y frontmatter válido. Si Freebuff no las lista en una sesión, la política de `AGENTS.md` se aplica sin ellas.

En una sesión de Freebuff iniciada desde la raíz del proyecto, el usuario ha visto las skills disponibles, incluidas las globales `ponytail*`. Eso confirma que aparecen en la sesión, no que el agente las use. Para comprobar el uso, pedir una tarea de desarrollo y revisar si el agente carga `ponytail`.

## 2. Cuándo se usa cada skill

| Tipo de tarea | Skill |
|---|---|
| Desarrollo habitual | ponytail (global, si existe) |
| Rediseño completo de interfaces | hallmark |
| Auditoría y refinamiento de UI/UX | impeccable |
| Accesibilidad y responsive design | impeccable |
| Diagramas de arquitectura | anatomy |
| Resto de tareas (especificación, plan, implementación, pruebas, depuración, revisión, seguridad, documentación, CI, entrega) | ver `AGENTS.md` 18.G |
| Revisión de código | ponytail-review (global, si existe) |
| Auditoría técnica | ponytail-audit (global, si existe) |
| Deuda técnica | ponytail-debt (global, si existe) |
| Mejoras y optimizaciones | ponytail-gain (global, si existe) |
| Ayuda sobre Ponytail | ponytail-help (global, si existe) |

Combinaciones permitidas: hallmark + impeccable en rediseños visuales importantes, con la dirección decidida antes de aplicar cambios. Una tarea con varias fases usa una skill por fase.

## 3. Cómo funciona la selección automática

No se ha verificado que Freebuff tenga comandos slash ni hooks de selección de skills como otros agentes, así que la configuración no depende de ellos. La selección funciona así:

1. `AGENTS.md` está en la raíz del proyecto y se carga como instrucción permanente de cada sesión.
2. Su sección 18 indica al agente que clasifique la tarea y elija skills sin preguntar.
3. El agente carga la skill con el mecanismo nativo `skill` si la lista como disponible; si no, lee `.agents/skills/<nombre>/SKILL.md` directamente.
4. Las referencias de cada skill se leen solo cuando la tarea las necesita.

La selección depende de la interpretación del agente sobre la descripción de cada skill (`description:` en el frontmatter). Por eso las descripciones de las skills locales no deben editarse para cambiar su comportamiento sin revisar la política.

## 4. Cómo se cargan las instrucciones

- Instrucciones del proyecto: `AGENTS.md` (raíz).
- Instrucciones de una skill: `SKILL.md` de su directorio, con frontmatter (`name`, `description`).
- Referencias auxiliares: archivos dentro del directorio de la skill (por ejemplo `references/` en hallmark o `reference/` en impeccable). Se leen bajo demanda.

No se copia el contenido de las skills dentro de `AGENTS.md`.

## 5. Cómo agregar una skill nueva

1. Crear `.agents/skills/<nombre>/SKILL.md` con frontmatter válido: `name` igual al nombre del directorio, y `description` que indique cuándo usarla.
2. Si procede de un repositorio externo, registrarla en `skills-lock.json` con origen y commit reales (`npx skills add <owner/repo> --skill <nombre> --yes` lo gestiona).
3. Añadirla a la tabla de la sección 18.B de `AGENTS.md` y a la sección 2 de este documento, en el mismo cambio.

## 6. Cómo verificar que una skill está disponible

Forma directa: pedir al agente que cargue la skill con el mecanismo nativo `skill`. Si responde con el contenido del `SKILL.md` y la ruta del directorio, la skill se descubre. Prueba hecha el 2026-12-13 con `incremental-implementation`: devolvió su contenido y la ruta `.agents/skills/incremental-implementation/`.

Comprobaciones de archivos:

- Comprobar que existe `.agents/skills/<nombre>/SKILL.md`.
- Comprobar que `name:` coincide con el directorio:
  ```bash
  grep -n "^name:" .agents/skills/*/SKILL.md
  ```
- Pedir al agente una tarea de su tipo y comprobar que la menciona o lee su `SKILL.md`.

Esta comprobación de archivos no demuestra que Freebuff la detecte de forma nativa. Para afirmar detección nativa hay que observar en la sesión que el agente la carga.

## 7. Cómo evitar duplicaciones con skills globales y locales

- Si una skill existe en local y en global con el mismo nombre, no está comprobado cuál prevalece en Freebuff. Para evitar la ambigüedad, no mantener copias del mismo nombre en ambos sitios.
- No copiar skills globales a `.agents/skills/` salvo que el proyecto deba fijar una versión; en ese caso registrarla en `skills-lock.json`.
- Las skills `ponytail*` se mantienen fuera del proyecto. Si se instalan globalmente, esta documentación y `AGENTS.md` no cambian.

## 8. Cómo resolver problemas de detección

| Síntoma | Causa probable | Solución |
|---|---|---|
| El agente no usa una skill | `SKILL.md` ausente o `name:` distinto del directorio | Corregir el frontmatter y el nombre |
| El agente pregunta qué skill usar | La política no se leyó | Comprobar que `AGENTS.md` está en la raíz y que contiene la sección 18 |
| Skill `ponytail*` no encontrada | No instalada globalmente | Instalarla globalmente o ignorar; la política sigue aplicándose |
| Instrucciones contradictorias | Dos archivos definen la misma regla | Dejar la regla en `AGENTS.md` y enlazarla desde aquí |
| Cambios de `AGENTS.md` sin efecto | Sesión iniciada antes del cambio | Iniciar una sesión nueva desde la raíz del proyecto |

## 9. Cómo mantener las reglas actualizadas

- Cambiar la política solo en `AGENTS.md` (sección 18). Este documento describe, no duplica reglas.
- Al añadir o retirar una skill, actualizar en el mismo cambio: `AGENTS.md` (18.B), este documento (secciones 1 y 2) y `skills-lock.json` si aplica.
- No modificar el contenido de las skills instaladas para adaptar la política.

## 10. Ejemplos prácticos

| Solicitud | Skills seleccionadas | Motivo |
|---|---|---|
| "Crea un módulo de autenticación" | ponytail (si existe) | Desarrollo habitual de backend |
| "Rediseña el dashboard" | hallmark, impeccable | Rediseño visual; impeccable valida calidad y accesibilidad |
| "Revisa la calidad del código" | ponytail-review (si existe) | Revisión de código |
| "Realiza una auditoría técnica" | ponytail-audit (si existe) | Auditoría técnica |
| "Crea un diagrama de arquitectura" | anatomy | Figura isométrica explicativa |
| "Revisa la accesibilidad del formulario de login" | impeccable | Accesibilidad de interfaz |

## 11. Limitaciones

- La detección nativa está comprobada con el mecanismo `skill` de Freebuff: devuelve el `SKILL.md` de la skill pedida y su directorio base. Lo que no se puede forzar es que el modelo elija la skill correcta: depende de su `description:` y de la política de `AGENTS.md`.
- Los comandos slash (`/skill:nombre`) y los hooks de Claude Code o Codex no se asumen como disponibles en Freebuff.

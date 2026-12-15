# 048 — Ciclo de vida desde el paquete publicado

## Estado

Implementado y verificado el 2026-12-14 con `create-saintstack-app@0.1.1` empaquetado con `npm
pack` e instalado en un proyecto vacío, y con una aplicación `core,products` generada desde ese
tarball, migrada contra PostgreSQL 17 y arrancada. Cierra la Fase E del informe
`docs/audits/comprehensive-project-audit.md`. La publicación de la versión corregida queda pendiente
de un `version`/`publish` nuevo.

**Bloqueante conocido:** el frontend de la aplicación generada no compila porque el pin apunta a
`@saint333/api-client@0.2.0` y esa versión es anterior al contrato actual. `0.3.0`, ya publicada,
tampoco basta: se publicó antes de ADR 047 y no incluye `/auth/forgot-password` ni
`/auth/reset-password`. Comprobado con el `dist` del monorepo copiado sobre el paquete instalado:
la web generada compila y prerenderiza sus cuatro rutas, así que el único problema es la versión
publicada. Resuelto el 2026-12-14: `@saint333/api-client@0.4.0` se publicó en GitHub Packages y el pin de `PUBLISHED_VERSIONS` apunta a esa versión. Una app `core,products` generada desde el tarball compila la API (`nest build`) y la web (`next build`).

Complementa a ADR 033 (lock, diff y upgrade), ADR 038 (el CLI como paquete npm) y ADR 046 (RLS en
las aplicaciones generadas).

## Contexto

ADR 038 verificó la **generación** desde una instalación npm, pero no el ciclo de vida
(`doctor`, `diff`, `upgrade`). Al probarlo con el tarball se encontraron tres defectos:

1. **La copia empaquetada estaba incompleta.** `scripts/build-package.mjs` copia a `platform/` lo
   que declara el catálogo. `prisma.service.ts` y la migración de RLS se añadieron al generador en
   ADR 046 sin declararlos, así que el paquete publicado abortaba con
   `Archivo declarado inexistente` y no generaba ningún proyecto.
2. **Las migraciones de RLS no entraban en el lock.** `platform.lock.json` listaba solo las
   migraciones del catálogo; `doctor` avisaba de cinco migraciones no declaradas y la validación
   estructural de la generación podía rechazar el proyecto.
3. **El destino del ciclo de vida exigía un repositorio git.** `materializeTarget` resolvía la
   versión destino con etiquetas `platform-v<X.Y.Z>`; instalado desde npm no hay repositorio ni
   etiquetas, así que `diff` y `upgrade` fallaban con `fatal: not a git repository`.
4. **Faltaban archivos de los módulos en los manifiestos.** El módulo de correo
   `common/mail/*` (ADR 047), `password-reset.service.ts`, `password-reset.dto.ts` y
   `audit-log-response.dto.ts` existían en el repositorio y ningún manifiesto los declaraba: el
   API de la aplicación generada no compilaba. La migración `20261214000750_add_password_reset_tokens`
   tampoco estaba declarada ni su modelo `PasswordResetToken`, así que el validador de propiedad de
   tablas rechazaba la generación en cuanto se declaraba la migración.

## Decisión

1. **El catálogo declara todo lo que el generador lee.** `PLATFORM_TRANSFORMED_FILES` incluye
   `apps/api/src/infrastructure/prisma/prisma.service.ts` y la migración
   `20261213090000_rls_multi_tenant`, con las transformaciones `prisma-service` y `rls-migration`.
   `PLATFORM_RLS_MIGRATION` es la única fuente del nombre: la consumen el empaquetado y el CLI.
2. **Prueba de cobertura del empaquetado.** `tooling/cli/src/packaging.test.ts` compara las rutas
   que `generate.ts` lee del repositorio con las que el catálogo declara, comprueba que **cada
   import relativo** de un archivo empaquetado apunta a otro archivo empaquetado y verifica el
   facade de Prisma y la migración de RLS. Un archivo nuevo que el generador lea y nadie declare,
   o un manifiesto al que le falte un archivo importado, rompe la prueba en el monorepo y no en la
   instalación del usuario.
3. **Las migraciones de RLS forman parte del proyecto generado.** `generatedMigrations` combina las
   de la composición con las de RLS; el lock y la validación estructural usan esa lista, así que
   `doctor` informa `0 pendientes` en un proyecto recién generado.
4. **Destino empaquetado.** Si la raíz de la plataforma no es un repositorio git, `materializeTarget`
   usa la copia `platform/` incluida como árbol destino de la versión instalada (`PLATFORM_VERSION`).
   No se copia ni se borra: se usa en el sitio y `cleanup` no hace nada. Con repositorio se mantiene
   el comportamiento de ADR 033 (etiquetas, `git archive`, extracción temporal). Pedir `--to` una
   versión distinta de la instalada es un error que indica qué versión incluye el paquete.

   Se descartó descargar el árbol de otra versión desde el registro: añadiría red al ciclo de vida y
   una fuente de verdad distinta del paquete que el usuario ya tiene instalado.
5. **Los archivos de usuario idénticos no se listan.** `diff` distingue `unchanged` de
   `keep-local` comparando el contenido también para los archivos `user-owned`: una aplicación
   recién generada ya no informa «conservar tus cambios: README.md». Se aplica el mismo criterio
   que a las migraciones presentes.

## Consecuencias

- `npx create-saintstack-app` genera y `saintstack doctor|diff|upgrade` funciona sobre la misma
  instalación, sin repositorio y sin etiquetas. El ciclo de vida completo (aplicar cambios,
  migrar, fusionar) sigue necesitando un proyecto instalado y una base de datos, que es lo esperado.
- Solo se puede comparar y actualizar **hacia la versión instalada**. Actualizar de versión exige
  instalar el paquete nuevo; es el mismo modelo que `upgrade` ya tenía, ahora explícito.
- En el monorepo, `diff` y `upgrade` siguen dependiendo de que la etiqueta `platform-v<X.Y.Z>` del
  release contenga el catálogo con el que se ejecuta el CLI. Una etiqueta vieja con un catálogo más
  nuevo falla con `Archivo declarado inexistente`: es correcto (no hay destino reproducible) pero el
  mensaje no lo explica. Queda como mejora pendiente, no como defecto de esta fase.
- Los archivos de propiedad del usuario siguen sin sobrescribirse ni borrarse (ADR 034); solo dejan
  de aparecer cuando su contenido ya coincide con el destino.
- El frontend generado depende de la versión publicada de `@saint333/api-client`. Publicar el
  cliente y subir el pin del generador son un solo paso: separarlos deja aplicaciones que instalan
  y arrancan pero no compilan la web.

## Verificación

Con el tarball instalado en un proyecto vacío (`284` archivos de plataforma):

```text
create-saintstack-app demo-app --modules=core,products --no-install --no-git   → escribe el proyecto
saint333 doctor                                                              → metadatos OK, 0 modificados, 0 pendientes
saint333 diff                                                                → destino plataforma 0.1.1, ya está al día
saint333 upgrade --check                                                     → mismo plan, sin escribir
saint333 outdated --offline                                                  → versiones fijadas de los paquetes publicados
```

Y sobre la aplicación generada, con PostgreSQL 17:

```text
pnpm db:deploy   → todas las migraciones aplicadas (incluidas las de RLS por módulo)
pnpm db:roles    → app_runtime sin superusuario ni BYPASSRLS, 7/7 tablas protegidas
pnpm db:seed     → administrador con SUPER_ADMIN
pnpm build       → API compila; la web falla por el api-client 0.2.0 publicado (ver bloqueante)
pnpm --filter ./apps/api start → /health 200, login 200, /auth/session con permisos, /products 200 con X-Organization-Id
```

Pruebas: `tooling/cli` 26 archivos / 207 pruebas en verde; `tooling/module-catalog` 6 archivos /
51 pruebas en verde; `tsc --noEmit` y `eslint src` limpios en el CLI y build del catálogo.

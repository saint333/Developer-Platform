# 045 — Distribución de los paquetes de runtime de las aplicaciones generadas

- **Estado:** Propuesto (sin implementar; requiere una decisión de publicación del propietario)
- **Fecha:** 2026-12-12
- **Relacionado:** ADR 016 (GitHub Packages), ADR 038 (distribución pública del CLI), ADR 043
  (nombre público del CLI), ADR 033–037 (ciclo de vida de las aplicaciones generadas)

## Contexto

`create-saintstack-app@0.1.1` se instala desde npm público, pero la aplicación que genera fija
`@saint333/ui`, `@saint333/layouts` y `@saint333/api-client` con versiones explícitas y las resuelve
contra **GitHub Packages**, un registro con acceso restringido. Un usuario externo puede instalar el
generador y no puede instalar su resultado sin un token con `read:packages` y acceso a la cuenta
propietaria. Es una experiencia de instalación incompleta, no un defecto de generación.

El ciclo de vida (`doctor`, `outdated`, `diff`, `upgrade`, `verify-backup`) se ejecuta desde el
repositorio porque `diff` y `upgrade` necesitan etiquetas `platform-v<X.Y.Z>` del monorepo (ADR 038).
Una instalación npm no es un repositorio, así que el ciclo no funciona desde el paquete publicado.

## Alternativas

### A. Mantener GitHub Packages y documentar el requisito

- Coste: nulo en código; un `.npmrc` de usuario con un PAT `read:packages`.
- Seguridad: los paquetes siguen privados y con control de acceso por cuenta.
- Adopción: cada usuario externo necesita una cuenta de GitHub y acceso concedido por el
  propietario. No es un producto instalable por terceros.
- Compatibilidad: ninguna rotura. Es el estado actual.

### B. Publicar `ui`, `layouts` y `api-client` en npm público

- Requisitos técnicos verificables antes de decidir: `publishConfig` con
  `registry: https://registry.npmjs.org` y `access: public`; que el `dist` ESM pase `check:esm`
  (hoy pasa en workspace y en `.tgz`); que ningún artefacto incluya código interno; licencia
  explícita (hoy `UNLICENSED` impide publicar sin cambiarla); y revisar que los paquetes no arrastren
  `@saint333/config-tailwind` como dependencia de runtime (`ui` lo declara en `dependencies` con
  `workspace:*`, lo que impide publicarlo tal cual).
- Seguridad: el código de UI pasa a ser público y redistribuible; no hay datos ni secretos en esos
  paquetes, pero es una decisión de producto.
- Mantenimiento: dos registros y dos credenciales; Changesets admite ambos, pero hay que separar
  tokens (npm y GitHub) igual que ya se hace en el workflow de publicación.
- Impacto en proyectos existentes: ninguno si las versiones publicadas son las mismas; sí cambia la
  fuente para proyectos nuevos.

### C. Vendorizar los paquetes en la aplicación generada

- El generador copia el `dist` de los tres paquetes a `vendor/` y fija `file:vendor/...`.
- Ventaja: la aplicación generada queda instalable sin credenciales ni registry.
- Coste: cada aplicación lleva ~1 MB extra, hay que mantener el vendor en cada `upgrade` y se pierde
  la trazabilidad de versión del registry. `verify-generated-app.sh` ya usa este mecanismo con
  `.tgz` locales, así que el camino está probado, pero es una herramienta de verificación, no un
  canal de distribución.

## Decisión propuesta

Mantener **A** como estado por defecto y preparar **B** como objetivo, sin ejecutarla: publicar
paquetes y cambiar la fuente de dependencias de los consumidores es una decisión del propietario y
está fuera del alcance de una remediación técnica.

Trabajo previo necesario para B, en orden:

1. Resolver `@saint333/config-tailwind` de `ui`: moverlo a `devDependencies` o publicarlo.
2. Elegir licencia para los tres paquetes (`UNLICENSED` → licencia explícita).
3. Añadir un segundo `publishConfig`/script que publique en npm público sin tocar GitHub Packages.
4. Verificar `check:esm --packed` y la instalación desde el tarball público en un proyecto limpio.
5. Documentar el cambio en `docs/development/commands.md` y en el README del generador.

## Ciclo de vida desde una instalación npm

Desacoplar `diff`/`upgrade` del repositorio exigiría distribuir, dentro del paquete publicado, el
árbol de la plataforma de cada versión (código, migraciones, hashes y línea base) y resolver la
versión de destino desde el propio paquete en lugar de una etiqueta Git. Es viable —el paquete ya
incluye `platform/` con las fuentes de generación—, pero cambia la semántica de `--to`: pasaría de
"etiqueta del repositorio" a "versión del paquete instalado", y obliga a versionar el paquete para
cada release de plataforma. No se propone ahora: requiere decidir primero el punto anterior.

## Consecuencias de no decidir

- El generador sigue siendo instalable, pero su salida no lo es para terceros sin acceso.
- Los informes y el README deben decir explícitamente que se necesita un token de GitHub Packages.
- La certificación de producción no cambia por este ADR: sigue bloqueada por RLS, despliegue real y
  monitorización (ver `docs/audits/2026-12-certificacion-remediacion-produccion.md`).

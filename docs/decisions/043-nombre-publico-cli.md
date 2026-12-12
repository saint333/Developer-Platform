# ADR 043 — Nombre público del CLI: `create-saintstack-app`

- **Estado:** Aceptado
- **Fecha:** 2026-12-11
- **Fase:** FASE 6 (CLI generador)
- **Relacionado:** ADR 038 (distribución pública del CLI), ADR 016 (GitHub Packages)

## Contexto

ADR 038 fijó la distribución del CLI en npm público con el nombre `@saint333/create-app`. Al
intentar la primera publicación real, npm autenticó correctamente la cuenta `saintcode333` y rechazó
la creación del paquete con `E404`:

```text
E404: 404 Not Found - PUT https://registry.npmjs.org/@saint333%2fcreate-app - Not found
```

El usuario npm `saint333` ya estaba ocupado por otra cuenta; por eso la cuenta personal se registró
como `saintcode333`. El alcance `@saint333` pertenece a la cuenta `saint333` y no al token
disponible. Cambiar el token no resuelve el problema: se necesita acceso a ese alcance, que no está
disponible.

El paquete nunca se ha publicado, por lo que renombrarlo ahora no rompe instalaciones existentes.
La alternativa de publicar como `@saintcode333/create-app` funciona técnicamente, pero expone un
nombre de usuario personal en el comando público y no transmite producto.

## Decisión

El CLI se publica en npm público como paquete **sin alcance** `create-saintstack-app`:

- **Comando principal:** `npx create-saintstack-app@latest <nombre>`.
- **Convención npm:** `npm create saintstack-app@latest <nombre>` resuelve el mismo paquete.
- **Binarios:** `create-saintstack-app` y `create-app` apuntan a `dist/index.js`; `saintstack` y el
  alias de compatibilidad `saint333` apuntan a `dist/saintstack.js`.
- **Registro:** npm público (`https://registry.npmjs.org`), acceso público, versión `0.1.1`.
- **Metadatos:** `platform.lock.json` registra `create-saintstack-app@<versión>` como generador.
- **GitHub Packages:** los paquetes de plataforma (`@saint333/ui`, `@saint333/layouts`,
  `@saint333/api-client` y el catálogo) conservan el alcance `@saint333`; el cambio afecta solo al
  nombre público del CLI.

El resto de la decisión de ADR 038 —bundle con esbuild, fuentes en `platform/`, dotfiles
renombrados, detección de raíz y lifecycle desde el repositorio— se mantiene sin cambios. Este ADR
sustituye únicamente el nombre del paquete y los binarios públicos.

## Alternativas descartadas

- **`@saint333/create-app`:** el alcance no está controlado por la cuenta disponible; npm responde
  `E404` aunque el token sea válido.
- **`@saintcode333/create-app`:** publicable, pero ata el producto al nombre personal de la cuenta y
  no se considera un nombre profesional.
- **Publicar solo en GitHub Packages:** obligaría a cada usuario a autenticarse contra GitHub para
  instalar el generador, contrario al objetivo de distribución pública de ADR 038.
- **`saint333-create-app`:** conserva el nombre de usuario ocupado en el comando y es menos legible.

## Estado de publicación

El 2026-12-12 el workflow de publicación autenticó contra npm y envió `create-saintstack-app@0.1.1`.
npm la dejó inicialmente en **staged publishing** y creó el placeholder público `0.0.0-stage`; tras
la aprobación con 2FA quedó pública. Verificado con `npm view create-saintstack-app@0.1.1` (versión
`latest`), `npm pack` (368 archivos; integridad `sha512-sKoEmqC04OFx4...`) e instalación desde el
tarball publicado: el binario listó los 19 módulos y generó una aplicación `core,products` de 171
archivos, 13 modelos y sin `.env`. Etiqueta y release `create-saintstack-app@0.1.1` creadas sobre
`8e684e9`.

## Consecuencias

- La documentación vigente, el `README`, el workflow de CI, los filtros de pnpm y los metadatos de
  las aplicaciones generadas usan `create-saintstack-app`.
- Los informes y ADR históricos conservan `@saint333/create-app` como registro de lo decidido en su
  momento; ADR 038 queda superado solo en el nombre.
- El alias `saint333` del lifecycle se mantiene para no romper guiones internos, pero la superficie
  documentada pasa a `saintstack`.
- La publicación se verificó con `npm view create-saintstack-app@0.1.1`, `npm pack` y una generación
  real desde el paquete publicado.

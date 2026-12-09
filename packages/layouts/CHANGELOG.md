# @saint333/layouts

## 0.1.2

### Patch Changes

- e0e64a9: Corregir los especificadores relativos del build (`dist`) para que los paquetes se puedan importar en Node ESM, y verificar la resolución también sobre el `.tgz` publicado.
- Updated dependencies [e0e64a9]
  - @saint333/ui@0.1.2

## 0.1.1

### Patch Changes

- 264b259: Corregir el consumo de estilos fuera del monorepo: `config-tailwind` y `tailwindcss` como dependencias reales, entrada `@saint333/layouts/styles.css` y `@source` para que Tailwind genere las clases de los paquetes publicados.
- Updated dependencies [264b259]
  - @saint333/ui@0.1.1

## 0.1.0

### Minor Changes

- b37e42c: Publicar artefactos compilados (`dist` + declaraciones) en lugar del código fuente, para que los paquetes puedan consumirse desde proyectos fuera del monorepo.

### Patch Changes

- Updated dependencies [b37e42c]
  - @saint333/ui@0.1.0

---
"@saint333/ui": patch
"@saint333/layouts": patch
"@saint333/config-tailwind": patch
---

Corregir el consumo de estilos fuera del monorepo: `config-tailwind` y `tailwindcss` como dependencias reales, entrada `@saint333/layouts/styles.css` y `@source` para que Tailwind genere las clases de los paquetes publicados.

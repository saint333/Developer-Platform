# @saint333/create-app

CLI que genera una aplicación independiente a partir de una composición de módulos del catálogo de
la plataforma. No se publica como paquete: se ejecuta desde el repositorio (ADR 032).

```bash
pnpm --filter @saint333/create-app build
node dist/index.js --list-modules
node dist/index.js mi-tienda --modules=core,products --out=..
```

- `--preview` muestra el proyecto sin escribir.
- `--plan` muestra la composición resuelta.
- `--validate-config` valida un `platform.config.json`.
- Código `0`: completado; `1`: no se escribió nada; `2`: escrito pero falló `pnpm install`.

Documentación completa: [`docs/development/cli.md`](../../docs/development/cli.md).

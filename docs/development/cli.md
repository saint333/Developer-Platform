# CLI `create-saintstack-app`

Genera un proyecto independiente a partir de una selección de módulos del catálogo. La fuente
única de módulos es `@saint333/module-catalog` (ADR 028); el CLI no declara módulos propios.

## Requisitos

- Node `>=20.19`; pnpm 11.24.0 si se instalan dependencias.
- Instalado desde npm (`npm create saintstack-app`) o desde el repositorio con
  `pnpm install && pnpm --filter create-saintstack-app build`.
- Git y pnpm disponibles en el `PATH` si se usan la inicialización y la instalación automáticas.
- La distribución pública está implementada (ADR 038) y el nombre público quedó fijado en
  `create-saintstack-app` (ADR 043). La versión `0.1.1` está en staged publishing de npm y no es
  instalable hasta aprobarla con 2FA; el lifecycle (`diff`/`upgrade`) sigue ejecutándose desde el
  repositorio porque necesita etiquetas Git de la plataforma.

## Comandos

```bash
npm create saintstack-app@latest mi-tienda -- --modules=core,products
npx create-saintstack-app@latest mi-tienda
node tooling/cli/dist/index.js --list-modules
node tooling/cli/dist/index.js --plan --modules=inventory,sales
node tooling/cli/dist/index.js --plan --modules=users # expande el grupo de identidad
node tooling/cli/dist/index.js mi-tienda --modules=core,products --out=..
node tooling/cli/dist/index.js mi-tienda --preview --modules=core,products
node tooling/cli/dist/index.js --validate-config ./platform.config.json
```

| Opción | Efecto |
|---|---|
| `--modules=a,b` | Selección; acepta presets (`core`) y módulos reales. Por defecto `core`. |
| `--tenancy=single\|multi` | Modo de tenencia; `multi` por defecto. |
| `--template=app` | Plantilla de `tooling/templates`. |
| `--out=<dir>` | Directorio padre del proyecto; por defecto el actual. |
| `--preview` | Muestra archivos, modelos, tablas y migraciones sin escribir nada. |
| `--plan` | Resuelve y muestra selección, añadidos, advertencias y orden, sin generar. |
| `--validate-config <ruta>` | Valida `platform.config.json`: formato, módulos, dependencias, plantilla y nombre. |
| `--no-git`, `--no-install` | Omiten la inicialización de Git y la instalación de dependencias. |

`--list-modules` imprime presets y módulos con categoría, versión y dependencias obligatorias.

## Composiciones y grupo de identidad

Las dependencias de los manifiestos son de código. Además, el esquema Prisma exige un cierre de
modelos: si la composición usa autenticación, se añaden automáticamente los módulos de identidad que
falten (`organizations`, `permissions`, `users`, `roles`, `auth`), con el motivo en `--plan`. Es la
decisión de ADR 031; no hay inyecciones ad hoc en el CLI.

Toda selección válida del catálogo debe poder generarse. Una selección con un módulo desconocido,
con formato inválido o sin ningún módulo con migraciones se rechaza antes de escribir.

## Mensajes y códigos de salida

| Código | Significado |
|---|---|
| `0` | Comando completado. En generación, el proyecto se escribió y la instalación (si se pidió) terminó. |
| `1` | Error de uso, de composición o de generación. **No se escribió ningún proyecto.** |
| `2` | El proyecto **sí se escribió**, pero `pnpm install` falló. El mensaje indica el directorio y cómo reintentar. |

- Los errores de composición enumeran el módulo, la dependencia o el archivo implicados.
- Un nombre reservado por el sistema operativo (`con`, `nul`, `com1`, `lpt1`…) se rechaza.
- Un destino existente con contenido nunca se sobrescribe; uno vacío se publica de forma atómica.
- `--validate-config` comprueba que la plantilla exista en `tooling/templates`.

## Ciclo de vida (`saintstack`)

El binario `saintstack` (mismo paquete, `tooling/cli/dist/saintstack.js`) opera sobre una aplicación
ya generada. Se mantiene `saint333` como alias de compatibilidad. No modifica nada del monorepo y se
ejecuta dentro del proyecto:

| Comando | Efecto |
|---|---|
| `saintstack doctor [--json] [--dir <ruta>]` | Estado de metadatos e integridad frente al lock; sale con `1` si hay problemas. |
| `saintstack outdated [--offline]` | Compara los paquetes del lock con GitHub Packages y clasifica el riesgo. |
| `saintstack diff [--to <X.Y.Z>]` | Plan de tres vías contra la etiqueta `platform-v<X.Y.Z>`; no escribe. |
| `saintstack upgrade [--module <id>]... [--dry-run\|--check] [--migrate] [--backup <archivo>\|--allow-destructive] [--allow-major]` | Aplica el plan con copia previa, journal y restauración; con `--migrate` aplica migraciones, verifica el esquema, regenera Prisma y sincroniza permisos. |

Códigos de salida: `0` correcto o al día, `1` uso o metadatos inválidos, `2` escritura fallida y
revertida o paso posterior fallido, `3` conflictos, `4` major sin `--allow-major`, `5` migración
o esquema desalineado, `6` migración destructiva sin copia ni autorización. El detalle del flujo,
el ownership, las migraciones y los riesgos conocidos está en
[Aplicaciones generadas](./generated-apps.md).

## Documentación relacionada

- [Aplicaciones generadas](./generated-apps.md)
- [Composiciones y verificación](./compositions.md)
- [Comandos](./commands.md)

# ADR 029 — Generador de aplicaciones por composición de módulos

- **Estado:** Aceptado
- **Fecha:** 2026-12-08
- **Fase:** FASE 4 (generador), sobre los contratos de ADR 028
- **Relacionado:** ADR 003 (una base de datos por aplicación), ADR 016 (GitHub Packages),
  ADR 017 (CLI y plantillas), ADR 026 (multiempresa), ADR 028 (catálogo de módulos)

## Contexto

El CLI de ADR 017 copiaba una plantilla mínima y escribía `platform.config.json`, pero la
aplicación resultante no contenía los módulos seleccionados: no había backend, ni esquema Prisma,
ni migraciones, ni frontend. ADR 028 dejó el catálogo de módulos como fuente única de qué existe y
de qué depende cada módulo, con los artefactos declarados archivo a archivo.

Faltaba el paso que convierte una selección (`core,products`) en un proyecto independiente que
compile, migre y arranque.

## Decisión

### 1. El motor vive en `tooling/cli`; el catálogo solo declara

- `tooling/module-catalog` describe módulos, artefactos, migraciones, permisos y pruebas.
- `tooling/cli/src/generate.ts` compone; `tooling/cli/src/generation/*` contiene las
  transformaciones (Prisma, migraciones, seed, `AppModule`, navegación, validación estructural).
- `tooling/module-catalog/src/base.ts` declara los artefactos compartidos de la plataforma
  (`PLATFORM_SHARED_FILES`), la configuración común (`PLATFORM_CONFIGURATION_FILES`) y los archivos
  obligatorios de la plantilla (`PLATFORM_TEMPLATE_FILES`). No hay una segunda lista de módulos.

### 2. Composición del esquema Prisma desde el esquema real

El generador no mantiene un esquema por módulo ni inventa modelos:

1. Lee `apps/api/prisma/schema.prisma` y lo divide en bloques.
2. Conserva los modelos declarados por los módulos de la composición.
3. Elimina las relaciones inversas (`Campo[]`) hacia modelos ausentes; una clave foránea
   obligatoria hacia un modelo ausente es un error, no se elimina en silencio.
4. Verifica que cada relación conservada tenga su lado inverso y emite los enums usados al final,
   con su nombre real de PostgreSQL (`@@map`).

### 3. Migraciones reales filtradas por sentencia

Las migraciones del repositorio son SQL histórico escrito a mano. El generador conserva las
sentencias reales, en su orden, y descarta una sentencia completa cuando toca una tabla o un tipo
fuera de la composición:

- El filtrado es por sentencia, nunca por línea, y respeta cadenas, comentarios y bloques
  dollar-quoted (`DO $$ ... $$`), que se tratan como una unidad atómica.
- Reconoce tablas citadas y también índices y restricciones por el prefijo de su tabla
  (`DROP INDEX "product_variants_sku_key"` pertenece a `product_variants`).
- Los `CREATE TYPE` se comparan con el nombre del tipo en PostgreSQL, no con el nombre del enum de
  Prisma.
- Falla si una tabla del esquema compuesto no la crea ninguna migración, o si una migración crea
  una tabla que no está en el esquema.

### 4. Pruebas transversales condicionales

`quality.conditionalIntegrationTests` declara pruebas que solo tienen sentido con varios módulos
(`organization-isolation.integration.spec.ts` recorre productos, inventario, compras, ventas…). Se
copian solo si todos sus `requiresModules` están en la composición; si no, se omiten con una
advertencia. Sin esta regla, el `tsc` del proyecto generado fallaba por imports de módulos ausentes.

### 5. Escritura atómica y destinos seguros

- Todos los archivos se ensamblan en memoria; una colisión entre dos orígenes con contenidos
  distintos es un error.
- Las rutas se normalizan y se rechazan rutas absolutas, `..` y caracteres nulos.
- El proyecto se escribe en un directorio temporal hermano y se publica con un `rename` final. Un
  destino existente y no vacío se rechaza; un fallo no deja proyecto parcial.

### 6. Plantilla independiente, sin workspace

`tooling/templates/app` deja de ser una librería y pasa a ser la configuración de un proyecto
full-stack: `package.json` raíz, `pnpm-workspace.yaml`, `tsconfig.base.json`, `.npmrc`, `.gitignore`
y los archivos propios de cada app. Los paquetes `@saint333/*` se consumen con versiones publicadas
fijas (ADR 016), nunca con `workspace:`.

El `.npmrc` del proyecto solo declara el registry; el token de lectura va en la configuración de
usuario, porque pnpm ignora credenciales de un `.npmrc` versionado.

### 7. CLI

```text
create-saint333-app <nombre> [--modules=...] [--tenancy=single|multi] [--out=<dir>] [--preview]
create-saint333-app --list-modules
create-saint333-app --plan --modules=...
create-saint333-app --validate-config <ruta>
```

`--preview` muestra archivos, modelos, migraciones y advertencias sin escribir. La generación
imprime los módulos resueltos, el recuento de modelos/tablas/migraciones y los pasos siguientes.

## Alternativas descartadas

- **Esquema y migraciones por módulo:** obliga a mantener dos verdades (el esquema real y los
  fragmentos) y a reescribir el historial de migraciones.
- **Generar migraciones nuevas con `prisma migrate diff` en el momento de crear el proyecto:**
  exige una base de datos disponible durante la generación y pierde el SQL histórico revisado.
- **Copiar todos los archivos y dejar que TypeScript ignore lo que falta:** produce proyectos que
  compilan por accidente y fallan en runtime.
- **Publicar cada módulo como paquete npm:** descartado en ADR 028; la selección es configuración,
  no instalación de paquetes.

## Consecuencias

- Una composición produce un proyecto que instala, migra, arranca y compila sin tocar el monorepo.
- El catálogo sigue siendo la única fuente: añadir un módulo no requiere cambios en el motor si sus
  artefactos están declarados.
- El filtrado de migraciones depende de que el SQL histórico nombre tablas, índices y tipos de forma
  reconocible; una migración con SQL exótico debe revisarse al añadirla.
- Las pruebas transversales deben declararse como condicionales cuando dependan de varios módulos.
- El proyecto generado necesita un `.env` (copiado de `.env.example`) para los tests y el arranque,
  igual que el monorepo.

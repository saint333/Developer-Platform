# Fase 3 — Contratos y manifiestos de módulos

Informe final de la fase. Fecha: 2026-12-08. Sin commits ni push: los cambios están en el árbol de
trabajo pendientes de revisión.

## 1. Estado inicial

- No existía ningún contrato de módulo. La única descripción de composición era
  `tooling/cli/src/modules.ts`, un catálogo paralelo con 15 identificadores.
- Ese catálogo se había desviado del código: incluía `units`, `movements`, `transfers` y
  `stock-adjustments`, que no existen como módulos, y omitía `auth`, `audit`, `files`, `health`,
  `notifications`, `permissions`, `organizations` y `reports`.
- Las dependencias eran cinco aristas escritas a mano (`sales → products, inventory, customers`,
  `purchases → products, inventory, suppliers`, `inventory → products, warehouses`,
  `variants → products`), sin versiones ni comprobación de ciclos.
- La generación solo comprobaba que no faltaran dependencias; no detectaba módulos desconocidos,
  incompatibilidades, ciclos ni modos de tenancy. `inventory` sin `products` fallaba con
  «Faltan dependencias», en lugar de resolver la composición.
- `docs/architecture/modular-system.md` todavía afirmaba que `organizations` no existía, pese a
  ADR 026/027, y no listaba los módulos de negocio posteriores a `products`.
- No había forma de validar un `platform.config.json` ya generado.

## 2. Decisiones arquitectónicas

Registradas en **ADR 028** (`docs/decisions/028-contrato-manifiestos-modulos.md`):

1. Contrato TypeScript + Zod en un paquete privado `@saint333/module-catalog`, fuente única del
   formato. Descartados JSON+JSON Schema (duplica esquema y tipos), un archivo único de manifiestos
   (difícil de mantener y revisar), la reflexión del código NestJS/Prisma (frágil) y un registro de
   plugins en runtime (prohibido por la fase).
2. Un manifiesto por módulo real; describen artefactos y requisitos, no lógica de negocio.
3. `core` es un **preset** que se expande a los 9 módulos del núcleo y transversales; no un módulo
   inventado. Eliminados los identificadores que no existen en el código.
4. Resolver determinista con explicación de dependencias añadidas, detección de ciclos,
   incompatibilidades y versiones.
5. Tenancy explícita: los módulos `business` deben exigir autenticación, contexto de organización y
   aislamiento por organización; todos los manifiestos declaran los modos `single`/`multi` y el
   resolver rechaza una composición con un módulo que no admite el modo elegido.
6. Integridad contra el repositorio: las pruebas comprueban que módulos, rutas, migraciones, tests y
   documentación declarados existen.

`platform.config.json` incorpora `tenancyMode` (`multi` por defecto, conforme a ADR 026); las
configuraciones anteriores sin ese campo se siguen leyendo como `multi`.

## 3. Archivos

Creados:

```text
tooling/module-catalog/package.json
tooling/module-catalog/tsconfig.json
tooling/module-catalog/tsconfig.build.json
tooling/module-catalog/src/contract.ts
tooling/module-catalog/src/version.ts
tooling/module-catalog/src/validate.ts
tooling/module-catalog/src/resolve.ts
tooling/module-catalog/src/config.ts
tooling/module-catalog/src/catalog.ts
tooling/module-catalog/src/index.ts
tooling/module-catalog/src/manifests/{audit,auth,categories,customers,files,health,inventory,
  notifications,organizations,permissions,products,purchases,reports,roles,sales,suppliers,users,
  variants,warehouses}.ts
tooling/module-catalog/src/manifests/index.ts
tooling/module-catalog/src/{contract,validate,resolve,config,catalog}.test.ts
docs/architecture/module-contracts.md
docs/decisions/028-contrato-manifiestos-modulos.md
docs/audits/phase-3-module-contracts.md
```

Modificados:

```text
tooling/cli/package.json                      dependencia workspace del catálogo
tooling/cli/src/modules.ts                    delega en el catálogo; sin definiciones propias
tooling/cli/src/index.ts                      --list-modules, --plan, --validate-config, --tenancy
tooling/cli/src/generate.ts                   configuración construida con el catálogo
tooling/cli/src/modules.test.ts               pruebas del catálogo y del plan
tooling/cli/src/generate.test.ts              pruebas de resolución y tenancy en la generación
pnpm-lock.yaml                                enlace del nuevo paquete
AGENTS.md                                     estructura, regla de manifiestos y recuento de tests
DEVELOPER-PLATFORM-ARCHITECTURE.md            paquete, ADR 028 y sección de contratos
docs/architecture/modular-system.md           tabla de módulos, dependencias y checklist
docs/development/commands.md                  comandos y flags nuevos
```

## 4. Contrato

`defineModule` + `moduleManifestSchema` (Zod estricto, sin campos desconocidos):

- **Metadata:** `id` (minúsculas, sin separadores), `name`, `description` (mín. 10), `version`
  SemVer, `category` (`core` | `business` | `cross-cutting`), `status`
  (`stable` | `beta` | `planned` | `deprecated`).
- **Dependencies:** `required` y `optional` con rango de versión (por defecto `*`),
  `incompatibleWith` con motivo. Las transitivas se calculan al resolver, no se escriben.
- **Backend:** `nestModule`, `files`, `controllers`, `services`, `providers`, `useCases`,
  `repositories`, `dtos`, `guards`, `interceptors`.
- **Frontend:** `routes` (ruta + página), `components`, `hooks`, `services`, `navigation`
  (etiqueta, href y shell).
- **Database:** `models`, `relations`, `migrations`, `indexes`, `constraints`, `seeds`.
- **Security:** `permissions` (validados como `recurso.acción`), `roles`, `policies`,
  `protectedResources`, `authentication`, `organizationContext`, `isolation`, `tenancyModes`.
- **Configuration:** `envVars` (nombre en mayúsculas, obligatoria, descripción) y `options`.
- **Quality:** `unitTests`, `integrationTests`, `e2eTests`, `docs`.

Los bloques anidados usan `.prefault({})` para que un manifiesto pueda declarar solo lo que aporta
sin repetir arrays vacíos, sin perder el tipado de salida.

## 5. Catálogo y dependencias

19 módulos, exactamente los directorios de `apps/api/src/modules`.

| Módulo | Categoría | Dependencias obligatorias | Origen verificado |
|---|---|---|---|
| `auth` | core | `audit`, `organizations` | `AuthModule`/`AuthService` usan auditoría y contexto de organización |
| `users` | core | `audit` | `UsersService` registra auditoría |
| `roles` | core | `audit`, `permissions`, `users` | `RolesService` usa `UsersService` y permisos |
| `permissions` | core | `audit` | alta de permisos auditada |
| `organizations` | core | — | proveedor del contexto |
| `audit` | cross-cutting | — | módulo base |
| `notifications` | cross-cutting | — | solo depende de identidad |
| `files` | cross-cutting | `audit` | subida/borrado auditados |
| `health` | cross-cutting | — | solo Prisma |
| `categories` | business | `audit` | CRUD auditado |
| `products` | business | `audit`, `categories` | `CategoriesService.ensureExists` |
| `variants` | business | `audit`, `products` | `ProductsService` |
| `warehouses` | business | `audit` | CRUD auditado |
| `inventory` | business | `audit`, `products`, `warehouses` | imports de ambos servicios |
| `customers` | business | `audit` | CRUD auditado |
| `suppliers` | business | `audit` | CRUD auditado |
| `purchases` | business | `audit`, `inventory`, `products`, `suppliers`, `warehouses` | recepción que crea movimientos |
| `sales` | business | `audit`, `customers`, `inventory`, `products`, `warehouses` | confirmación que descuenta stock |
| `reports` | business | `inventory`, `purchases`, `sales` | compone los tres servicios |

Preset `core`: `audit`, `organizations`, `permissions`, `users`, `roles`, `auth`, `notifications`,
`files`, `health`.

## 6. Resolver

`resolveComposition(catalog, selection, tenancyMode)`:

1. Valida el catálogo completo; si es incoherente devuelve solo esos errores.
2. Rechaza identificadores desconocidos mostrando los disponibles.
3. Cierra el conjunto con dependencias obligatorias y transitivas y anota `requiredBy` por módulo.
4. Comprueba rangos de versión e incompatibilidades; acumula todos los errores.
5. Rechaza módulos que no admiten el modo de tenancy solicitado.
6. Ordena con Kahn, desempatando por el orden del catálogo: determinista y con cada módulo después
   de sus dependencias.

Ejemplo real (`--plan --modules=inventory,sales`): añade `audit`, `categories`, `products`,
`warehouses` y `customers`, y produce el orden `audit, categories, products, warehouses, inventory,
customers, sales`.

## 7. Integración con el CLI

- `--list-modules`: presets y módulos con categoría, versión y dependencias.
- `--plan --modules=a,b [--tenancy=single|multi]`: plan sin generar; código de salida 1 si hay
  errores.
- `--validate-config <ruta>`: valida formato, módulos, dependencias, versiones, incompatibilidades y
  modo de tenancy.
- Generación: escribe `{ name, template, modules, tenancyMode }` con los módulos resueltos.
- `tooling/cli/src/modules.ts` ya no declara ningún módulo: solo adapta el catálogo. El CLI sigue
  usando la plantilla existente; no se implementó generación de código (Fase 4).

## 8. Verificaciones ejecutadas

| Comprobación | Resultado |
|---|---|
| `pnpm run typecheck` | 11/11 tareas correctas |
| `pnpm run lint` | 11/11 tareas correctas |
| `pnpm run test` | 10/10 tareas correctas |
| `pnpm --filter @saint333/module-catalog run test` | 5 archivos, 41 pruebas |
| `pnpm --filter @saint333/create-app run test` | 2 archivos, 22 pruebas |
| `@saint333/api` (Jest unitario) | 19 suites, 118 pruebas |
| `@saint333/web` (Vitest) | 9 archivos, 20 pruebas |
| `@saint333/ui` (Vitest) | 14 archivos, 47 pruebas |
| `@saint333/api-client` (Vitest) | 1 archivo, 2 pruebas |
| `--list-modules`, `--plan`, `--validate-config` (correcto y erróneo) | Salidas y códigos de salida verificados a mano |
| `pnpm run build` | **Falló** en `@saint333/web` (ver limitaciones) |

Cobertura de las pruebas del catálogo: contrato (campos, identificadores, permisos, claves
desconocidas), manifiestos inválidos y duplicados, dependencias inexistentes/propias, ciclos,
incompatibilidades, rangos de versión, tenancy de negocio, modos `single`/`multi`, orden,
determinismo, dependencias opcionales, presets, `platform.config.json` y existencia real de cada
ruta, migración, test y documento declarado.

## 9. Resultados

- El catálogo coincide con los módulos reales y las dependencias salen de los imports, no de
  suposiciones.
- La composición deja de fallar por dependencias ausentes: se añaden y se explican.
- Los errores se agregan y el CLI los muestra todos con la lista de módulos disponibles.
- `core` sigue funcionando como selección por defecto, sin generar un módulo falso.
- Un módulo de negocio sin aislamiento organizacional, o sin declarar modos de tenancy, rompe la
  validación antes de generar.
- El CLI ya no puede desviarse en silencio: no tiene catálogo propio.

## 10. Limitaciones

- **Build de `apps/web`:** `next build` falla en este equipo con `TurbopackInternalError: Failed to
  write app endpoint /page`, causado por un proceso hijo que termina con `0xc0000142` al procesar
  `packages/layouts/dist/styles.css`. Es reproducible fuera del cambio (dos ejecuciones), afecta al
  worker de PostCSS/Turbopack en Windows y no toca ningún archivo de esta fase. Los demás paquetes
  compilan (5 de 7 tareas correctas; `@saint333/web` queda en rojo y la séptima tarea no llega a
  ejecutarse). No se ocultó ni se rodeó el fallo. En CI/Linux no se ha podido comprobar desde aquí.
  **Actualización (2026-12-08):** resuelto. La causa era una entrada corrupta de la caché
  persistente de Turbopack en `apps/web/.next`, no el código; tras borrarla, `pnpm run build` pasa
  7/7 tareas. Ver `docs/audits/phase-4-application-generator.md`.
- Los manifiestos **describen** artefactos; no generan código. La generación completa corresponde a
  la Fase 4.
- La prueba de integridad comprueba existencia de rutas, migraciones, tests y documentos, no que
  cada controlador o servicio declarado siga existiendo con ese nombre.
- No hay incompatibilidades reales declaradas; el mecanismo está probado con catálogos sintéticos.
- El rango de versiones soporta `*`, exacta, `^`, `~`, `>=`, `<=`, `>`, `<`; no es SemVer completo.
- `tenancyModes` está declarado y validado, pero solo `auth`/`organizations` cambian comportamiento
  real entre `single` y `multi`; el resto funciona igual en ambos modos.

## 11. Riesgos pendientes

- **Deriva de manifiestos:** mover un archivo o renombrar un servicio no rompe necesariamente la
  validación (solo se comprueban rutas declaradas). Mitigación: revisar el manifiesto en el mismo
  cambio que toca el módulo y ampliar la integridad si aparece deriva real.
- **Versión de módulo desconectada de Changesets:** los manifiestos usan `0.1.0` fijo; no se
  versionan al publicar paquetes. Habrá que decidir en una fase posterior si los módulos se
  versionan con la plataforma o de forma independiente.
- **Preset `core` como dependencia implícita:** el generador asume que la base técnica siempre está
  presente. Si un día se permite una app sin `auth`, el preset necesita revisión.
- **Duplicación futura de rutas de navegación:** los shells (`catalog`, `commerce`, `inventory`)
  están declarados por módulo; el generador de Fase 4 deberá agruparlos sin duplicar menús.
- **Build web bloqueado en local:** hasta resolverlo en el entorno (o verificarlo en CI), el quality
  gate de build no está completo en esta máquina.

## 12. Recomendación para iniciar la Fase 4

1. Usar `CATALOG` como única entrada del generador: selección → `resolveComposition` → plan, sin
   listas de módulos nuevas.
2. Definir en el manifiesto el mapeo exacto de archivos a copiar (backend, web, Prisma), hoy
   declarado a nivel de directorio; la generación estática necesita rutas de archivo.
3. Empezar por `core` + un módulo de negocio (`products`), verificar typecheck/build del proyecto
   generado y solo después ampliar.
4. Resolver primero el fallo de build de `@saint333/web` en el entorno o en CI: sin ese gate no se
   puede validar que una app generada compila.
5. Añadir una prueba de contrato para el generador: toda ruta declarada en `backend.files` y
   `frontend.routes[].page` debe existir en la app generada.

Quedo a la espera de autorización. No se ha hecho commit ni push, y no se ha avanzado a la Fase 4.

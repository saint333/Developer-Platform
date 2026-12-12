# Contratos y manifiestos de módulos

Documentación de la Fase 3 de plataforma (ADR 028). El sistema modular sigue siendo el de
[modular-system.md](modular-system.md); este documento describe cómo se declara y compone.

## Paquete

`@saint333/module-catalog` (`tooling/module-catalog`) es la única fuente de verdad. Es privado y
no se publica.

```text
tooling/module-catalog/src/
├── contract.ts       esquema Zod y tipos del manifiesto
├── validate.ts       validación de un manifiesto y del conjunto del catálogo
├── version.ts        rangos SemVer admitidos (*, ^, ~, >=, <=, >, <)
├── resolve.ts        expansión de presets y resolución de composiciones
├── config.ts         platform.config.json: generación y validación
├── catalog.ts        catálogo validado + presets
├── manifests/        un archivo por módulo real (19)
└── index.ts          API pública
```

Ningún paquete compartido de UI ni la aplicación importan este paquete: lo consumen el CLI y las
herramientas de composición.

## Contrato

`defineModule` acepta un objeto con esta forma. Los arrays pueden omitirse y se completan vacíos.

| Campo | Contenido |
|---|---|
| `id`, `name`, `description` | Identidad legible; `id` en minúsculas sin separadores. |
| `version` | SemVer `MAJOR.MINOR.PATCH`. |
| `category` | `core`, `business` o `cross-cutting`. |
| `status` | `stable`, `beta`, `planned` o `deprecated`. |
| `dependencies.required` | Dependencias obligatorias con rango de versión. |
| `dependencies.optional` | Dependencias que, si están, se aprovechan; no se añaden solas. |
| `dependencies.incompatibleWith` | Pares incompatibles con motivo. |
| `backend` | `nestModule`, `files`, `controllers`, `services`, `providers`, `useCases`, `repositories`, `dtos`, `guards`, `interceptors`. |
| `frontend` | `routes` (ruta + página), `components`, `hooks`, `services`, `navigation` (etiqueta, href y shell). |
| `database` | `models`, `relations`, `migrations`, `indexes`, `constraints`, `seeds`. |
| `security` | `permissions`, `roles`, `policies`, `protectedResources`, `authentication`, `organizationContext`, `isolation`, `tenancyModes` (`single`, `multi` o ambos). |
| `configuration` | `envVars` (nombre, obligatoria, descripción) y `options`. |
| `quality` | `unitTests`, `integrationTests`, `conditionalIntegrationTests`, `e2eTests`, `docs`. |

Los objetos son estrictos: un campo mal escrito falla en la validación en lugar de ignorarse.
Un manifiesto no ejecuta lógica ni contiene reglas de negocio: solo declara artefactos y
requisitos verificables.

## Catálogo

19 módulos, exactamente los que existen en `apps/api/src/modules`.

| Módulo | Categoría | Dependencias obligatorias |
|---|---|---|
| `auth` | core | `audit`, `organizations` |
| `users` | core | `audit` |
| `roles` | core | `audit`, `permissions`, `users` |
| `permissions` | core | `audit` |
| `organizations` | core | — |
| `audit` | cross-cutting | — |
| `notifications` | cross-cutting | — |
| `files` | cross-cutting | `audit` |
| `health` | cross-cutting | — |
| `categories` | business | `audit` |
| `products` | business | `audit`, `categories` |
| `variants` | business | `audit`, `products` |
| `warehouses` | business | `audit` |
| `inventory` | business | `audit`, `products`, `warehouses` |
| `customers` | business | `audit` |
| `suppliers` | business | `audit` |
| `purchases` | business | `audit`, `inventory`, `products`, `suppliers`, `warehouses` |
| `sales` | business | `audit`, `customers`, `inventory`, `products`, `warehouses` |
| `reports` | business | `inventory`, `purchases`, `sales` |

Las dependencias salen de los imports reales entre módulos (`*.module.ts` y `*.service.ts`), no de
una suposición. `inventory` importa `ProductsService` y `WarehousesService`; `reports` compone
`SalesService`, `PurchasesService` e `InventoryService`.

### Presets

Un preset es un alias que se expande antes de resolver, para no inventar módulos que no existen:

| Preset | Módulos |
|---|---|
| `core` | núcleo (`auth`, `users`, `roles`, `permissions`, `organizations`) y transversales (`audit`, `notifications`, `files`, `health`) |

`--modules=core` sigue siendo el valor por defecto del CLI. El CLI admite `--tenancy=single|multi`
(`multi` por defecto, según ADR 026); valida que cada módulo de la composición admita ese modo.
`platform.config.json` contiene `tenancyMode` y los módulos reales ya resueltos. Configuraciones
anteriores sin `tenancyMode` se leen como `multi`.

## Resolución

`resolveComposition(catalog, selection, tenancyMode, groups)` devuelve un plan:

```json
{
  "selection": ["inventory", "sales"],
  "requested": ["inventory", "sales"],
  "resolved": ["audit", "categories", "products", "warehouses", "inventory", "customers", "sales"],
  "added": [
    { "id": "audit", "requiredBy": ["categories", "products", "warehouses", "inventory", "customers", "sales"] },
    { "id": "categories", "requiredBy": ["products"] },
    { "id": "products", "requiredBy": ["inventory", "sales"] },
    { "id": "warehouses", "requiredBy": ["inventory", "sales"] },
    { "id": "customers", "requiredBy": ["sales"] }
  ],
  "order": ["audit", "categories", "products", "warehouses", "inventory", "customers", "sales"],
  "warnings": [],
  "errors": []
}
```

Algoritmo:

1. Valida el catálogo completo (si es incoherente, el plan solo trae esos errores).
2. Comprueba que cada identificador pedido existe; si no, error con la lista de disponibles.
3. Si algún módulo exige autenticación, expande el grupo `identity` antes de las dependencias, en el
   orden del catálogo y anotando el módulo que lo provoca (ADR 031). Los grupos no son
   dependencias: representan el cierre de modelos del esquema.
4. Cierra el conjunto con las dependencias obligatorias y transitivas, anotando quién exige cada
   módulo añadido.
5. Verifica rangos de versión en cada arista y pares incompatibles dentro del conjunto.
6. Ordena con Kahn usando el orden del catálogo como desempate: cada módulo queda después de sus
   dependencias y el resultado es el mismo ante la misma entrada.
7. Avisa de dependencias opcionales presentes (informativas) y devuelve los errores encontrados.

Los errores se acumulan; el CLI los muestra todos a la vez en lugar de detenerse en el primero.

## Tenancy (ADR 026)

Cada manifiesto declara explícitamente:

- `authentication`: `required`, `optional` o `none`.
- `organizationContext`: `required`, `optional` o `not-applicable`.
- `isolation`: `organization`, `user` o `none`.
- `tenancyModes`: modos de despliegue compatibles (`single`, `multi`); no se infieren de la política de aislamiento.

Reglas que la validación impone:

- Todo módulo `business` debe exigir autenticación, contexto de organización y aislamiento por
  organización. No hay excepciones ni valores implícitos.
- Cada manifiesto enumera explícitamente `tenancyModes`; el resolver recibe el modo de aplicación y
  rechaza la composición si un módulo no lo declara compatible.
- `notifications` declara ámbito de usuario (`not-applicable` + `user`); se documenta así porque su
  registro pertenece al usuario, no a datos de negocio (ADR 026, addendum).
- `audit` admite `optional` porque registra eventos sin organización (por ejemplo, un login).
- `organizations` es el proveedor del contexto: sus endpoints de descubrimiento funcionan sin
  organización (ADR 027).

## CLI

```text
create-saintstack-app --list-modules
create-saintstack-app --plan --modules=inventory,sales
create-saintstack-app --validate-config <ruta/platform.config.json>
create-saintstack-app mi-tienda --modules=core,products,inventory
```

- `--list-modules` imprime presets y módulos con categoría, versión y dependencias.
- `--plan` resuelve sin generar y muestra selección, añadidos, advertencias y orden.
- `--validate-config` valida un `platform.config.json` existente y muestra el plan resultante.
- `--out=<dir>` elige el directorio destino y `--preview` muestra archivos, modelos y migraciones sin
  escribir.
- La generación usa el mismo catálogo, compone backend, web, Prisma y migraciones, y escribe
  `{ name, template, modules, tenancyMode }` con los módulos resueltos (ADR 029).
- `verifyManifests` comprueba antes de componer que los modelos, FKs obligatorias, relaciones
  `A → B` y nombres de controllers, servicios, DTOs y componentes declarados existen (ADR 031).

`conditionalIntegrationTests` declara pruebas que recorren varios módulos: se copian solo si todos
sus `requiresModules` están en la composición.

El CLI no declara módulos propios: `tooling/cli/src/modules.ts` solo adapta el catálogo.

## Añadir un módulo

1. Implementar el módulo en `apps/api/src/modules/<id>` (y su feature de web si tiene interfaz).
2. Escribir `tooling/module-catalog/src/manifests/<id>.ts` con `defineModule`.
3. Declarar dependencias reales según los imports; no las deducir del orden del menú.
4. Declarar permisos `recurso.acción`, modelos y migraciones.
5. Si es de negocio, declarar `organizationContext: required` e `isolation: organization`.
6. Añadirlo a `manifests/index.ts`.
7. Ejecutar `pnpm --filter @saint333/module-catalog run test`: la prueba de integridad falla si una
   ruta, migración, test o documento declarado no existe.
8. Actualizar esta tabla y, si cambia una decisión, escribir un ADR.

## Composiciones de ejemplo

- **Tienda:** `core`, `products`, `variants`, `categories`, `customers`, `suppliers`, `inventory`,
  `purchases`, `sales`, `reports`.
- **Almacén:** `core`, `products`, `warehouses`, `inventory`, `purchases`, `suppliers`.

El plan añade lo que falte (`products` arrastra `categories`; `sales` arrastra `customers`,
`inventory` y `warehouses`) y explica el motivo de cada añadido.

## Limitaciones conocidas

- Los manifiestos declaran artefactos; el generador de ADR 029 los compone en un proyecto
  independiente.
- `verifyManifests` comprueba nombres de clases y componentes en los archivos declarados, modelos,
  FKs obligatorias y relaciones; no valida la firma ni el comportamiento de cada símbolo.
- No hay incompatibilidades reales declaradas todavía; el mecanismo está probado con catálogos
  sintéticos.
- El rango de versiones es un subconjunto de SemVer (`*`, `^`, `~`, `>=`, `<=`, `>`, `<`).

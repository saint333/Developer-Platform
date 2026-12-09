# Cierre definitivo de Fase 5 — Developer Platform

- **Fecha:** 2026-12-08
- **Rama:** `feat/phase-5-hardening`
- **Plan:** [`phase-5-plan.md`](./phase-5-plan.md) (T-01 a T-16)
- **Auditoría previa:** [`phase-5-verification.md`](./phase-5-verification.md)
- **Alcance:** empaquetado ESM, publicación pendiente, CI/Linux, Tier 2 y Tier 3 de aplicaciones
  generadas, E2E y documentación de cierre.

## Resultado

**APROBADA CON PENDIENTES.**

El código de Fase 5 está implementado y verificado localmente, incluido el Tier 3 completo que la
auditoría anterior no había podido ejecutar. Los artefactos candidatos `@saint333/ui@0.1.2` y
`@saint333/layouts@0.1.2` se generaron, instalaron y consumieron correctamente.

La fase **no queda publicada**: los paquetes 0.1.2 no están en GitHub Packages. La CI de la PR #8 ya
se ejecutó en GitHub/Linux y está en verde. Hasta que se publique 0.1.2 se mantiene
`server.deps.inline` en las aplicaciones.

## 1. Paquetes candidatos 0.1.2

Los `package.json` se elevaron temporalmente a 0.1.2 para empaquetar y probar los artefactos; después
se restauraron a 0.1.1. El cambio de versión real lo aplica Changesets, no esta rama.

| Comprobación | Resultado |
|---|---|
| `pnpm --filter @saint333/ui pack` | `saint333-ui-0.1.2.tgz` generado |
| `pnpm --filter @saint333/layouts pack` | `saint333-layouts-0.1.2.tgz` generado |
| Contenido de `ui` | 45 declaraciones `.d.ts`; `dist/index.js`, `dist/styles.css` y `exports` correctos |
| Contenido de `layouts` | 8 declaraciones `.d.ts`; `exports` correcto y dependencia `@saint333/ui@0.1.2` |
| `node scripts/check-esm.mjs --packed` | `ui`, `layouts` y `api-client` OK desde sus `.tgz` |
| Import ESM real desde el tarball | `@saint333/ui` 100 exports; `@saint333/layouts` 6 exports |
| Declaraciones con `moduleResolution: NodeNext` | `tsc` correcto con `strict`, `jsx: react-jsx` y `skipLibCheck: false` |
| Consumidor temporal | Instalación desde los `.tgz` 0.1.2, con overrides locales de `config-tailwind` y `design-system` |
| Registry | `npm view @saint333/ui@0.1.2` → 404; la última versión publicada es 0.1.1 |

El consumidor temporal usó React 19.3.1, TypeScript 5.9.3 y los tarballs de `ui`/`layouts` 0.1.2.
La comprobación de tipos incluyó `Button` y `DashboardLayout` y no necesitó `skipLibCheck`.

## 2. Verificaciones del repositorio

| Comando | Resultado |
|---|---|
| `pnpm run lint` | 11/11 tareas correctas |
| `pnpm run typecheck` | 11/11 tareas correctas |
| `pnpm run test` | 10/10 tareas; Jest 122 pruebas (20 suites), `ui` 47, `api-client` 2, `web` 20 |
| `pnpm --filter @saint333/module-catalog test` | 51 pruebas en 6 archivos |
| `pnpm --filter @saint333/create-app test` | 78 pruebas en 8 archivos |
| `pnpm run test:scripts` | 4/4 |
| `pnpm run check:esm` | `ui`, `layouts` y `api-client` OK en workspace |
| `node scripts/check-esm.mjs --packed` | Los tres `.tgz` OK |
| `pnpm run build` | 7/7 tareas |
| `pnpm run openapi:check` | Contrato y tipos sincronizados |
| `pnpm run build:storybook` | Build estático correcto |
| `pnpm exec changeset status` | Patch pendiente de `ui`, `layouts` y `web` (privado) |

## 3. Tier 2

Ejecutado con `scripts/verify-generated-app.sh` sobre una aplicación `core,products` y PostgreSQL 17
efímero en el puerto 5434:

- generación, instalación desde `.tgz` locales, migraciones, seed, typecheck, 13 suites de pruebas y
  build;
- API arrancada, `/health` 200, login 200 y `/organizations/{context,me}` 200;
- contenedor eliminado al terminar; sin bases ni credenciales del proyecto.

## 4. Tier 3 completo

Ejecutado el 2026-12-08 con `RUN_INTEGRATION=1` y `TENANCY_MODE=multi`:

```bash
PATH="/tmp/s333-bin:$PATH" \
DATABASE_URL='postgresql://ci:ci@localhost:5435/generated_app?schema=public' \
TEST_DATABASE_URL='postgresql://ci:ci@localhost:5435/generated_it?schema=public' \
TENANCY_MODE=multi RUN_INTEGRATION=1 \
bash scripts/verify-generated-app.sh completa \
  audit,organizations,permissions,users,roles,auth,notifications,files,health,categories,products,variants,warehouses,inventory,customers,suppliers,purchases,sales,reports \
  /tmp/s333-tier3
```

Resultado: **verde de extremo a extremo**.

| Etapa | Evidencia |
|---|---|
| Generación | Composición completa (19 módulos seleccionados) |
| Instalación | Dependencias `@saint333/*` desde los `.tgz` 0.1.2 |
| Migraciones y seed | Aplicadas sobre base exclusiva `generated_app` |
| Pruebas unitarias | **19 suites, 118 pruebas en verde** |
| Pruebas de integración | **9 suites, 46 pruebas en verde** |
| Typecheck y build | Correctos |
| API | Arrancada en `:4100`; todos los módulos cargados, incluidos `reports`, `sales`, `purchases`, `inventory` y `variants` |
| Smoke HTTP | `/health`, login y organizaciones correctos |

El lockfile generado apunta a `saint333-ui-0.1.2.tgz` y `saint333-layouts-0.1.2.tgz`, y
`apps/web/node_modules` contiene ambas versiones 0.1.2. La instalación no consultó GitHub Packages.

Entorno aislado: contenedor `postgres:17` temporal `s333-tier3-pg` en el puerto 5435, usuario `ci` y
bases `generated_app` y `generated_it`. No se usó PostgreSQL de desarrollo ni credenciales
existentes. Como el host no tiene `psql`, se usó un shim temporal que ejecuta `psql` dentro del
contenedor; el contenedor se eliminó al terminar.

## 5. CI y Linux

Los workflows están escritos y revisados:

- `ci.yml` ejecuta `verify` en Ubuntu con Node 24, pnpm 11.24.0 y PostgreSQL 17: install congelado,
  lint, typecheck, pruebas, integración, build, `check:esm`, negativo de composición inválida,
  Storybook y `openapi:check`.
- El job `generated-app` prueba `core,products` y `core,inventory` con PostgreSQL 17 y artefactos
  locales.
- `compositions.yml` se ejecuta los lunes a las 03:00 con matriz de composiciones y
  `RUN_INTEGRATION=1`.
- `publish` solo corre en `main` y usa `changesets/action`.

### Primera ejecución real (PR #8)

La primera ejecución encontró un defecto en `scripts/verify-generated-app.sh`:

- generaba overrides con el nombre `@saint333/saint333-ui` en lugar de `@saint333/ui`;
- escribía `pnpm.overrides` en `package.json`, que pnpm 11 ignora.

Por eso `verify` y `e2e` pasaron, pero los dos `generated-app` fallaron con `401` al intentar
resolver `@saint333/*` desde GitHub Packages sin credenciales. El script ahora construye los nombres
correctos y escribe `overrides` en el `pnpm-workspace.yaml` del proyecto generado. Tier 2 y Tier 3 se
repitieron en local con los `.tgz` locales y el lockfile confirma que se usaron esos artefactos.

La segunda ejecución (run [48216303060](https://github.com/saint333/Developer-Platform/actions/runs/48216303060))
quedó en verde: `verify` (2m27s), `e2e` (2m16s), `generated-app (productos)` (1m55s) y
`generated-app (inventario)` (2m17s). `publish` se omitió por no ser `main`.

## 6. E2E de aplicaciones generadas

No implementado. El Tier 3 actual cubre integración real, migraciones, seed, build y smoke HTTP,
pero no levanta Playwright sobre la aplicación generada. El E2E de Playwright existente sigue siendo
el del monorepo (login, logout y navegación protegida). Queda como trabajo posterior; no se presenta
como verificado.

## 7. Limitaciones y pendientes

1. **Publicación:** `ui@0.1.2` y `layouts@0.1.2` no están publicados. El changeset está preparado y
   `web` (privado) también se versiona por `updateInternalDependencies`, sin publicarse.
2. **CI:** la PR #8 ya tiene `verify`, `e2e` y los dos `generated-app` en verde en Linux.
3. **E2E generado:** pendiente de implementar sobre las composiciones de referencia.
4. **Transición de Vitest:** `server.deps.inline` se retira después de publicar 0.1.2, junto con la
   actualización de `PUBLISHED_VERSIONS`.
5. **CLI:** sigue siendo repo-local (ADR 032); no se publica.
6. **Organizaciones:** el CRUD sigue fuera de alcance; la segunda organización se crea por SQL/seed.

## 8. Procedimiento de publicación

1. Abrir y revisar la PR de `feat/phase-5-hardening` contra `main`; esperar CI en verde.
2. Fusionar la PR.
3. El job `publish` de `main` ejecutará `changesets/action`. Con el changeset pendiente, abrirá la PR
   `chore(config): versionar paquetes` con `ui`/`layouts` 0.1.2.
4. Fusionar esa PR de versiones. El siguiente `publish` publicará los paquetes en GitHub Packages.
5. Verificar:

   ```bash
   npm view @saint333/ui@0.1.2 version --registry=https://npm.pkg.github.com
   npm view @saint333/layouts@0.1.2 version --registry=https://npm.pkg.github.com
   ```

6. En un cambio posterior: actualizar `PUBLISHED_VERSIONS` a 0.1.2, retirar `server.deps.inline` de
   `apps/web/vitest.config.ts` y de la plantilla, y regenerar la documentación de compatibilidad.

## 9. Clasificación

| Criterio | Estado |
|---|---|
| ESM en workspace y `.tgz` | Aprobado |
| Declaraciones TypeScript `NodeNext` | Aprobado |
| Tier 2 | Aprobado |
| Tier 3 completo con integración y multi-tenancy | Aprobado localmente |
| CI en GitHub/Linux | Aprobado: PR #8 con todos los jobs en verde |
| Publicación 0.1.2 | Pendiente de autorización y ejecución del workflow |
| E2E de aplicaciones generadas | Pendiente |
| Documentación de cierre | Aprobada |

**Clasificación final: APROBADA CON PENDIENTES.** No hay defectos abiertos en lo verificado; los
pendientes son de publicación y de validación en GitHub, no de implementación local.

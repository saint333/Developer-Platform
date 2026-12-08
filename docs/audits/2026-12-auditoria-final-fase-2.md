# Auditoría final — Fase 2 (multiempresa)

- **Rama:** `feature/phase-2-multi-tenancy`
- **HEAD:** `69f4a8e`
- **Referencias:** ADR 026 (multiempresa), ADR 027 (arranque del contexto de organización), `AGENTS.md`
- **Fecha:** 2026-12-08

Sin commits ni push. Sin cambios de rama. Las migraciones solo se aplicaron sobre una base PostgreSQL temporal y desechable (`localhost:5436`); nunca sobre producción. No se borraron datos de desarrollo.

---

## 1. Resumen ejecutivo

La Fase 2 queda **APROBADA**. El aislamiento por organización está implementado en todos los módulos de negocio y demostrado con pruebas de integración contra PostgreSQL real; el cambio de organización funciona y está cubierto por pruebas de navegador; las migraciones conservan los datos y no son destructivas.

Se encontraron **siete problemas**. Seis se corrigieron en esta auditoría y uno se resolvió como decisión documentada:

| # | Problema | Severidad | Estado |
|---|---|---|---|
| 1 | Un admin de la organización A podía cambiar contraseña o estado de un usuario miembro `ACTIVE` de B | Alta (seguridad) | Corregido |
| 2 | La caché de TanStack Query no se descartaba al cambiar de organización | Media | Corregido |
| 3 | En modo `multi`, una sesión nueva no podía arrancar el selector (`400` en `/organizations/*`) | Bloqueante | Corregido (ADR 027) |
| 4 | El límite de login (5 intentos/15 min) se aplicaba a **todas** las rutas por el guard global | Alta (disponibilidad) | Corregido |
| 5 | Validación laxa de `X-Organization-Id` (aceptaba 36 caracteres no UUID) | Baja | Corregido |
| 6 | Escrituras por `where: { id }` tras una lectura filtrada (no atómicas) | Baja | Corregido |
| 7 | Las notificaciones son por usuario, no por organización | Informativo | Decisión documentada |

El defecto 4 apareció al ejecutar las E2E: la API devolvía `429` en `/warehouses` y `/organizations/me` por consumir el cupo de login. Es un fallo real que habría afectado a cualquier cliente tras cinco peticiones por cuarto de hora.

---

## 2. Módulos inspeccionados

Método: lectura de servicios y controladores, revisión de llamadas Prisma (`findUnique`, `findFirst`, `findMany`, `create`, `update`, `updateMany`, `count`, `aggregate`, `$transaction`) y contraste con las pruebas de integración.

| Módulo | Resultado | Observaciones |
|---|---|---|
| `organizations` | Correcto | Contexto en `single`/`multi`, membresías, validación de cabecera. Endpoints de descubrimiento por identidad (ADR 027). |
| `auth` | Correcto | Sesión activa, `User.isActive` y membresía comprobadas en cada petición; refresh rotativo con revocación de familia. |
| `users` | Corregido | Identidad global; escritura administrativa acotada a la organización (defecto 1). |
| `roles` | Correcto | Catálogo global; asignación validada contra membresía `ACTIVE`; conteos por organización. |
| `products` | Corregido | Escritura ahora con `where: { id, organizationId }` (defecto 6). |
| `categories` | Corregido | Igual que productos. |
| `warehouses` | Corregido | Igual que productos. |
| `variants` | Correcto | Valida el producto con `products.getById(organizationId, …)`; su `id` no tiene clave compuesta, pero no hay escritura sin `organizationId` previo. |
| `customers` | Corregido | Escritura con clave compuesta. |
| `suppliers` | Corregido | Escritura con clave compuesta. |
| `purchases` | Correcto | Cabecera y líneas con organización; recepción transaccional e idempotente; resumen corregido. |
| `sales` | Correcto | Igual que compras; confirmación descuenta stock y rechaza saldo negativo. |
| `inventory` | Correcto | Saldos, movimientos e idempotencia por organización. |
| `reports` | Correcto | Solo compone `sales.summary`, `purchases.summary` e `inventory.summary` con el `organizationId` del contexto. |
| `files` | Correcto | Acceso filtrado por organización y propietario/permiso. |
| `audit` | Correcto | `list` filtra por organización; `record` admite `organizationId` nulo solo en eventos sin organización (login). |
| `notifications` | Correcto con matiz | Ámbito por `userId`; ver decisión 7. |
| `prisma/seed.ts` | Correcto | Idempotente; organización predeterminada explícita; no depende de HTTP. |

---

## 3. Problemas encontrados

Los siete de la sección 1, con su detalle:

1. **Escritura cruzada de usuarios.** `update`/`updateStatus` localizaban al usuario con `getById(organizationId, id)` pero escribían con `where: { id }` sobre la entidad global `User`.
2. **Caché entre organizaciones.** 24 claves de consulta sin `organizationId` (`["sales", page, status]`, `["products", …]`, `["reports","overview", …]`, etc.) y `selectOrganization` solo cambiaba estado y `sessionStorage`.
3. **Arranque bloqueado en `multi`.** `/organizations/context` y `/organizations/me` exigían organización resuelta; el frontend solo envía la cabecera si ya tiene una. Con `TENANCY_MODE=multi` por defecto, el primer inicio de sesión recibía `400` y el selector no aparecía.
4. **Throttler de login global.** `ThrottlerModule.forRoot` registraba un throttler con nombre `login` y el guard global aplica todos los registrados: 5 peticiones por 15 minutos para cualquier ruta.
5. **Cabecera laxa.** `/^[0-9a-f-]{36}$/i` aceptaba valores que no son UUID (p. ej. 36 guiones); la membresía posterior lo rechazaba, así que no era explotable.
6. **Escrituras no atómicas.** Tras la lectura filtrada, la escritura iba por `id`. No explotable con `organizationId` inmutable, pero el filtro no viajaba con la escritura.
7. **Notificaciones sin organización.** Un usuario ve sus notificaciones en cualquiera de sus organizaciones.

---

## 4. Problemas corregidos

### 4.1 Escritura cruzada de usuarios (`apps/api/src/modules/users/users.service.ts`)

Nuevo `assertNotSharedWithOtherOrganization(prisma, organizationId, id, actorId)`, llamado en `update` y `updateStatus` tras `getById`. Devuelve `403` si el usuario destino es miembro `ACTIVE` de otra organización; el propio usuario puede seguir editando su perfil.

Pruebas: integración («un administrador de A no puede cambiar el estado ni la contraseña de un usuario de B») y unitaria («rechaza cambiar un usuario que es miembro activo de otra organización»). La prueba de integración falla si se retiran las dos llamadas al helper y pasa con ellas.

### 4.2 Caché al cambiar de organización (`apps/web/features/auth/organization-selector.tsx`)

`switchOrganization` descarta las consultas de datos antes de cambiar el contexto, conservando las claves `organizations`:

```ts
queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== "organizations" });
```

Se usa tanto en la selección manual como en la auto-selección, para que ninguna pantalla quede con un estado de error o con datos previos.

### 4.3 Arranque del selector en modo `multi` (ADR 027)

- Nueva `IdentityStrategy` (nombre `jwt-identity`) y `IdentityGuard`: validan token, sesión y usuario activo **sin** organización ni permisos.
- `/organizations/context` y `/organizations/me` usan `IdentityGuard`; el resto de endpoints siguen con `JwtAuthGuard`.
- `AuthProvider` resuelve la organización activa **antes** de marcar la sesión como autenticada: consulta `/organizations/me`, conserva la guardada si sigue siendo válida y, si no, toma la primera. Así ninguna consulta de datos sale sin `X-Organization-Id`.
- El selector deja de renderizarse mientras no haya organización, lo que evita el aviso de componente controlado/no controlado.

### 4.4 Límite de login solo en `/auth/login` (`apps/api/src/app.module.ts`, `auth.controller.ts`)

`ThrottlerModule.forRoot` registra solo el límite general (120/min) y el estricto se aplica en la ruta de login con `@Throttle({ default: { limit: LOGIN_THROTTLE_LIMIT, ttl: 15 min } })`. La prueba `auth.controller.spec.ts` sigue verificando `401` hasta el límite y `429` después.

### 4.5 Cabecera UUID estricta (`organization-context.service.ts`)

`UUID_PATTERN` exige el formato 8-4-4-4-12; la prueba de integración de cabecera inválida sigue en verde.

### 4.6 Escrituras atómicas (`products`, `categories`, `warehouses`, `customers`, `suppliers`)

`update` y `updateStatus` usan `where: { id, organizationId }`, apoyándose en las claves compuestas `(organization_id, id)` que crea la migración. El `404` sigue devolviéndolo la lectura previa.

### 4.7 Notificaciones (decisión)

Se mantienen por usuario: `notifications` no tiene `organization_id` y el registro pertenece al usuario, no a datos de negocio de una organización. Documentado en el addendum de ADR 026; no requiere migración.

### 4.8 Documentación

- Nuevo ADR 027 con decisión, alternativas, motivo y consecuencias.
- Addendum en ADR 026: `TENANCY_MODE=multi` por defecto y su efecto en instalaciones existentes, administración de usuarios globales, notificaciones y arranque del contexto.
- `.env.example`: `TENANCY_MODE` documentado (valor `multi`, coherente con el código).
- `docs/development/commands.md`: nueva semilla de E2E y cifras actualizadas.

---

## 5. Pruebas ejecutadas y resultados

Entorno: PostgreSQL 17 en contenedor temporal (`localhost:5436`), migraciones desplegadas, seed y semilla de E2E aplicados. API en `localhost:4000` (`TENANCY_MODE=multi`), web en `localhost:3000`.

| Comprobación | Comando | Resultado |
|---|---|---|
| Validación de Prisma | `npx prisma validate` | **OK** |
| Migraciones | `npx prisma migrate deploy` + `migrate status` | **OK** — 10 migraciones, esquema al día |
| Semillas | `db:seed` y `db:seed:e2e` | **OK** — idempotentes |
| Typecheck | `pnpm run typecheck` | **OK** — 9 tareas |
| Lint | `pnpm run lint` | **OK** |
| Unitarias API | `pnpm run test` (`apps/api`) | **OK** — 19 suites, 118 pruebas |
| Integración API | `jest.integration.config.js`, `TEST_DATABASE_URL=…:5436` | **OK** — 9 suites, 46 pruebas |
| Frontend | `pnpm run test` (`apps/web`, Vitest) | **OK** — 9 archivos, 20 pruebas |
| E2E | `pnpm run test:e2e` (API + web + PostgreSQL reales) | **OK** — 5 pruebas en verde |
| Build API | `pnpm run build` (`apps/api`) | **OK** |
| Build web (webpack) | `npx next build --webpack` | **OK** |
| Build web (Turbopack) | `pnpm --filter @saint333/web run build` | **FALLA** por entorno: panic de Turbopack al procesar `packages/layouts/dist/styles.css` (proceso hijo `0xc0000142`) |

E2E ejecutadas (5/5):

1. `auth`: la navegación protegida exige sesión y el cierre la revoca.
2. `auth`: las credenciales inválidas no abren sesión.
3. `organization-selector`: un usuario con dos organizaciones ve el selector y ambas opciones.
4. `organization-selector`: cambiar de organización actualiza los datos, persiste y no deja datos de la anterior.
5. `organization-selector`: una organización ajena no se puede seleccionar manipulando `sessionStorage`.

Sobre el build con Turbopack: el fallo es reproducible en este Windows y ocurre en el pipeline PostCSS sobre CSS ya compilado de `packages/layouts`, no en el código modificado; con webpack el mismo árbol compila. **No se ha verificado la causa raíz**; debe confirmarse en CI/Linux.

---

## 6. Pruebas pendientes

1. **Modo `single` en navegador.** No se ejecutó una instancia con `TENANCY_MODE=single`. Está cubierto por la prueba de componente (`organization-selector.test.tsx`: sin selector ni petición de membresías) y por la integración (`single` resuelve la organización predeterminada sin cabecera).
2. **Migración sobre base con datos reales.** Se aplicó sobre base vacía; el backfill está verificado por inspección, no ejecutando sobre una copia de producción.
3. **CI.** El workflow se actualizó (semilla de E2E), pero no se ejecutó en GitHub Actions desde aquí.
4. **Reproducción del duplicado de `purchases.summary`.** No conseguida con distintas formas de líneas. El resumen cuenta cabeceras y lee líneas por separado; la regresión de compras pasa. **El bug no está demostrado.**

---

## 7. Riesgos restantes

1. **Sin RLS.** El aislamiento depende de que cada consulta pase `organizationId`; una consulta nueva sin filtro no la detectaría la base de datos. Asumido en ADR 026, con ADR propio pendiente.
2. **Membresía desactivada a mitad de sesión.** La siguiente petición recibe `403`, pero la interfaz muestra el error sin volver a pedir la lista de organizaciones; hace falta recargar.
3. **Petición en vuelo durante el cambio.** Si una petición lanzada con la organización anterior resuelve después del cambio, puede repoblar su clave de caché. Ventana estrecha, no reproducida.
4. **`TENANCY_MODE=multi` por defecto.** Una instalación existente que no lo configure pasa a exigir cabecera; el frontend la resuelve solo, pero conviene documentarlo en la guía de actualización (hecho en ADR 026).
5. **Build con Turbopack en Windows.** Falla por entorno; verificar en Linux/CI.

---

## 8. Estado de las migraciones

### `20261204120000_add_multi_tenancy`

- Crea `organizations` y `organization_members` e inserta la organización predeterminada con id fijo.
- Añade `organization_id` nullable, hace backfill (las líneas heredan la organización de su cabecera) y aborta con `RAISE EXCEPTION` si queda alguna fila sin organización.
- Aplica `NOT NULL`, sustituye índices únicos globales por compuestos y recrea las claves foráneas como compuestas `(organization_id, referencia)`, impidiendo relacionar entidades de organizaciones distintas en la base de datos.
- **No borra datos**: solo elimina índices y constraints para recrearlos.

### `20261204130000_variants_cascade_product`

- Cambia únicamente `ON DELETE` de `product_variants(organization_id, product_id)` de `RESTRICT` a `CASCADE`, manteniendo la FK compuesta.

Aplicadas correctamente sobre base nueva; semillas idempotentes verificadas ejecutándolas dos veces.

---

## 9. Estado del selector

| Requisito | Evidencia |
|---|---|
| Visible solo en `multi` | `selectorEnabled` del backend; prueba de componente devuelve `null` en `single`; E2E en `multi` |
| Usuario con dos organizaciones | E2E 3: aparecen las dos opciones |
| Selección de otra organización | E2E 4 |
| Datos actualizados tras el cambio | E2E 4: «Almacén Norte» aparece y «Almacén Centro» desaparece |
| Persistencia en la sesión | E2E 4: sobrevive a una recarga (`sessionStorage`) |
| Sin datos de la organización anterior | `removeQueries` + aserciones `toHaveCount(0)` |
| Rechazo de organización ajena | E2E 5: manipulando `sessionStorage` vuelve a una válida; integración: `403` con organización ajena |
| Arranque en sesión nueva | `AuthProvider` resuelve la organización antes de marcar la sesión como autenticada |
| Modo `single` | Prueba de componente + integración (no se ejecutó una instancia en navegador) |

---

## 10. Revisión Git

- **Rama:** `feature/phase-2-multi-tenancy`; **HEAD:** `69f4a8e`. Sin commits ni push en esta auditoría.
- **`git diff --check`:** sin errores (solo avisos LF→CRLF de Git en Windows).
- **Cambios de esta auditoría:** 22 archivos modificados (+172/−48) y 7 nuevos:
  - API: `identity.strategy.ts`, `identity.guard.ts`, `prisma/e2e-organizations.ts`, servicios de `products`, `categories`, `warehouses`, `customers`, `suppliers`, `users`, `organization-context`, `organizations.controller`, `auth.module`, `auth.controller` y su spec, `app.module`, `config/env.ts`, `package.json`.
  - Web: `auth-provider.tsx`, `organization-selector.tsx`, `organization-selector.test.tsx`.
  - E2E: `e2e/organization-selector.spec.ts`.
  - Docs: ADR 027, addendum ADR 026, `commands.md`, este informe.
  - CI: semilla de E2E en `ci.yml`.
- **Migraciones:** no modificadas.
- **Secretos:** búsqueda de contraseñas, API keys, secretos y claves privadas en el diff: sin hallazgos. Las credenciales de las E2E se pasaron por variables de entorno de una base temporal y no se escribieron en el repositorio.
- No se descartaron cambios existentes ni se alteró trabajo ajeno a la fase.

---

## 11. Recomendación final

**APROBADA.**

Criterio de cierre:

| Criterio | Estado |
|---|---|
| Aislamiento demostrado en los módulos empresariales | Cumplido — inspección de 17 módulos + 46 pruebas de integración |
| Sin accesos cruzados entre organizaciones | Cumplido — defecto de usuarios corregido y con regresión; organización ajena rechazada por backend y por UI |
| Cambio de organización funcional | Cumplido — 3 pruebas E2E en verde |
| Migraciones preservan datos | Cumplido por inspección y aplicación limpia; pendiente de ejecutar sobre copia con datos |
| Integración y E2E relevantes en verde | Cumplido — 46 de integración y 5 E2E |
| Sin errores críticos pendientes | Cumplido |

Pendientes recomendados para las siguientes fases: RLS como defensa adicional, reacción de la UI a la pérdida de membresía, verificación del build con Turbopack en Linux y ejecución del workflow actualizado en CI.

Los cambios están sin confirmar. No se ha hecho commit ni push; queda a la espera de autorización explícita.

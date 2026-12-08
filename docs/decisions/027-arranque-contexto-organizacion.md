# ADR 027 — Arranque del contexto de organización

- **Estado:** aceptado
- **Fecha:** 2026-12-08
- **Relacionado:** ADR 026 (multiempresa), ADR 007/010 (sesiones y CSRF)

## Contexto

ADR 026 hace que, en modo `multi`, `OrganizationContextService` exija la cabecera `X-Organization-Id` validada contra una membresía `ACTIVE`. El frontend envía esa cabecera cuando ya tiene una organización activa, guardada en `sessionStorage`.

Eso deja un ciclo sin salida en el primer inicio de sesión de una pestaña nueva:

1. Sin organización guardada, el cliente no envía `X-Organization-Id`.
2. `GET /organizations/context` y `GET /organizations/me` —los endpoints que permiten descubrir el modo y las organizaciones— estaban protegidos por `JwtAuthGuard`, que resuelve organización en cada petición.
3. El backend respondía `400` y el selector nunca llegaba a pintarse: no había forma de elegir organización.

Con `TENANCY_MODE=multi` como valor por defecto, ese caso es el primero que ve cualquier instalación nueva.

## Decisión

Separar dos niveles de autenticación:

1. **Identidad con organización** (`JwtStrategy`, guard `JwtAuthGuard`): valida token, sesión activa, usuario activo y resuelve organización y permisos. Es la vía de **todos** los endpoints de negocio.
2. **Solo identidad** (`IdentityStrategy`, guard `IdentityGuard`, estrategia `jwt-identity`): valida token, sesión activa y usuario activo, sin organización ni permisos. Se usa **únicamente** en los endpoints de descubrimiento `GET /organizations/context` y `GET /organizations/me`.

En el frontend, la organización activa se fija **antes** de dar la sesión por autenticada:

- `AuthProvider` consulta `/organizations/me` con el token recién obtenido (restauración de sesión o login).
- Conserva la organización guardada si el usuario sigue siendo miembro; si no, toma la primera.
- Guarda el resultado en `sessionStorage` y solo entonces marca `status = "authenticated"`, de modo que ninguna consulta de datos salga sin cabecera.
- Al cambiar de organización —incluida la auto-selección— se descartan las consultas de datos de TanStack Query (`removeQueries`), porque sus claves no incluyen `organizationId`.

## Alternativas descartadas

- **Cabecera opcional con respaldo a la primera membresía:** rompe la regla de ADR 026 de contexto explícito y hace que la organización efectiva dependa del orden de datos. Descartada.
- **Endpoint de membresías sin autenticación:** expone la pertenencia de un usuario. Descartada.
- **Guardar la organización en una cookie firmada:** añade estado y otra vía de validación, sin resolver el caso de la primera sesión. Descartada.
- **Pedir al usuario que elija en cada inicio de sesión:** sigue necesitando un endpoint que funcione sin organización y empeora la experiencia. Descartada.

## Consecuencias

- Los endpoints de descubrimiento no tienen permisos ni organización: cualquier controlador nuevo debe usar `JwtAuthGuard`, y `IdentityGuard` queda reservado a identidad.
- Una organización manipulada en `sessionStorage` no da acceso: el frontend la descarta si no está en las membresías y el backend devuelve `403` si se envía una ajena.
- Las pruebas que cubren esto son `e2e/organization-selector.spec.ts` (selector visible, cambio con actualización de datos, persistencia y rechazo de organización ajena) y `organization-selector.test.tsx` (sin selector en modo `single`).
- El modo `single` no cambia: no hay cabecera y la organización es la predeterminada.

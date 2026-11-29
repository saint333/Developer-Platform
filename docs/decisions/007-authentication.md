# ADR 007: Autenticación con cookies HttpOnly y refresh tokens rotativos

- **Estado:** Aceptado
- **Fecha:** 2026-11-29

## Decisión

- Contraseñas con **Argon2id**.
- Access token JWT de corta duración y refresh token rotativo, revocable y almacenado de forma segura en el servidor (hash, no en claro).
- En aplicaciones web, los tokens viajan en cookies `HttpOnly`, `Secure` en producción y `SameSite` apropiado.
- Prohibido almacenar tokens en `localStorage`.
- Protección CSRF y validación de origen en endpoints que usan cookies.

## Alternativas evaluadas

- **Tokens en `localStorage`:** accesibles por scripts; vulnerables a XSS.
- **Sesiones de servidor sin JWT:** válido y muy seguro; se descarta solo porque el JWT corto con refresh revocable cubre el caso y mantiene el backend desacoplable. Se revisará si surge un motivo.
- **Proveedor externo de identidad:** delega seguridad, pero añade dependencia y coste; no requerido por el plan.

## Motivo

Las cookies `HttpOnly` mitigan el robo de tokens por XSS. La rotación de refresh tokens permite detectar reutilización y revocar sesiones.

## Consecuencias

- Se necesitan endpoints de login, logout, refresh, revocación de sesiones y cambio de contraseña.
- Hay que implementar protección CSRF concreta (pendiente, FASE 3).
- Rate limiting y biblioteca concreta pendientes, FASE 3.
- Estos detalles se implementan en FASE 3, no en FASE 0.

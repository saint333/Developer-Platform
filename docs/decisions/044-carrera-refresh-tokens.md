# ADR 044 — La carrera concurrente de refresh tokens no revoca la familia

- **Estado:** Aceptado (implementado el 2026-12-12)
- **Fecha:** 2026-12-12
- **Relacionado:** ADR 007 (autenticación), ADR 010 (backend core), ADR 026 (multiempresa)

## Contexto

`SessionService.rotate` revocaba toda la familia de sesiones cuando la revocación condicionada
(`updateMany where revokedAt: null`) no cambiaba ninguna fila. Ese camino se activaba en dos
situaciones distintas que el código trataba igual:

1. **Reutilización real:** el token ya estaba revocado cuando la petición lo leyó. Es el escenario
   de robo de token que la detección de reutilización existe para castigar.
2. **Carrera legítima:** el token estaba activo al leerlo y otra petición del mismo cliente lo rotó
   durante la petición (dos pestañas que renuevan a la vez). La petición perdedora revocaba la
   familia y con ella el sucesor válido que acababa de emitir la ganadora.

El resultado del caso 2 era que un cliente legítimo perdía la sesión por abrir una segunda pestaña.
Proteger solo el cliente no basta: `refreshPromiseRef` deduplica llamadas dentro de un documento,
no entre pestañas.

## Decisión

1. **Distinguir los dos casos por el estado leído.** Si el token tenía `revokedAt = null` al leerlo
   y la revocación condicionada no gana, la petición perdedora responde `401` **sin revocar la
   familia** y sin emitir token. Si el token llega ya revocado, se mantiene la revocación de familia
   como hasta ahora.
2. **Reclamación y sucesor en una sola transacción.** La revocación del token usado y la creación
   del nuevo se ejecutan en `$transaction`, de modo que un fallo al crear el sucesor no deja el
   token consumido sin reemplazo.
3. **Un reintento acotado en el cliente.** `refreshSession` reintenta una vez tras
   `REFRESH_RETRY_DELAY_MS` (250 ms). La petición perdedora de la carrera usa en ese reintento la
   cookie nueva que ya escribió la pestaña ganadora. El access token sigue solo en memoria y el
   refresh token sigue en cookie `HttpOnly`; nada se guarda en `localStorage`.
4. **No se amplía ninguna ventana de tolerancia en el servidor.** No hay periodo de gracia: un token
   revocado presentado más tarde sigue revocando la familia.

## Alternativas descartadas

- **Devolver el mismo sucesor a la petición perdedora.** Requeriría guardar el token en claro (o
  cifrado con una clave adicional) para poder reproducirlo; contradice la regla de persistir solo el
  hash SHA-256.
- **Ventana de gracia por tiempo.** Un token robado podría usarse durante la ventana sin castigo. Se
  descarta por seguridad, no por coste.
- **Coordinación entre pestañas con `BroadcastChannel` o Web Locks.** Reduce la frecuencia del caso,
  pero no lo elimina (pestañas en navegadores distintos, procesos suspendidos) y añade estado
  compartido que hay que probar. El reintento cubre el caso sin estado nuevo.
- **Desactivar la detección de reutilización.** Cambiaría una propiedad de seguridad por comodidad.

## Consecuencias

- Dos pestañas que renuevan a la vez conservan la sesión: una rota y la otra reintenta y obtiene su
  propio par de tokens en la misma familia.
- Un atacante que presente el token viejo **en paralelo** ya no destruye la familia, pero tampoco
  obtiene ningún token. La reutilización posterior a la rotación sigue revocando la familia, que es
  el escenario que importa para detectar un token robado.
- Cada rotación concurrente perdida consume una petición HTTP extra (máximo dos intentos).
- Pruebas: unitarias en `session.service.spec.ts` (la carrera no revoca la familia y no emite token)
  y de integración en `session.service.integration.spec.ts` (tras la carrera el sucesor de la
  ganadora sigue siendo utilizable), más `apps/web/features/auth/api.test.ts` para el reintento.

## Riesgos abiertos

- El reintento vive en el cliente web; un consumidor distinto de la API debe implementar la misma
  política o aceptar que la petición perdedora reciba `401`.
- No se ha ejecutado la suite de integración en esta sesión por falta de PostgreSQL y Docker en el
  entorno de trabajo. La prueba existe y la ejecuta CI. Hasta verla en verde, el ADR no debe citarse
  como evidencia de comportamiento verificado en base de datos.

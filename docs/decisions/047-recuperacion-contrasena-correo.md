# 047 — Recuperación de contraseña por correo y proveedor de correo

## Estado

Implementado en `apps/api` y `apps/web`. Verificado contra PostgreSQL 17 y en navegador real
(Playwright). Cierra el pendiente de la sección 17 de `AGENTS.md` sobre proveedor de email y reset
autoservicio.

## Contexto

ADR 011 dejó la recuperación de contraseña fuera de alcance: solo existía el cambio autenticado
desde dentro de la sesión. Un usuario que olvidaba su contraseña no podía recuperar la cuenta sin
intervención manual. El pendiente tenía dos partes inseparables: el flujo de reset (token, endpoint,
pantallas) y un transporte de correo real, porque sin correo el enlace nunca llega al usuario.

La restricción de coste es dura: la plataforma no tiene presupuesto para un proveedor de pago, y el
flujo debe poder probarse en local y en CI sin cuenta ni red.

## Decisión

### 1. Proveedor: Resend, con plan gratuito permanente

Resend ofrece 3.000 correos al mes y 100 al día sin coste, con API HTTP simple y sin SDK de Node
obligatorio. Se elige frente a alternativas descartadas:

- **SMTP genérico** (por ejemplo Gmail): requiere credenciales personales, tiene límites bajos y el
  envío desde cuentas personales es frágil.
- **SendGrid / Mailgun**: planes gratuitos más limitados o con periodo de prueba, y SDK propio.
- **Amazon SES**: salida de sandbox y configuración de dominio más costosas que el flujo actual.

El transporte se implementa con `fetch` nativo de Node, sin dependencia nueva: la API HTTP de Resend
es un `POST` con dos cabeceras. Esto evita un ADR de dependencia y una superficie de actualización.

### 2. Puerto `MailService` y dos transportes

`apps/api/src/common/mail/mail.service.ts` declara la clase abstracta `MailService` con un único
método `send(message)`. Hay dos implementaciones:

- `ResendMailService`: petición a la API HTTP con un tiempo de espera de 10 segundos. Solo registra
  el estado de error, nunca el cuerpo, porque puede contener datos del destinatario.
- `LogMailService`: escribe el mensaje en el log y no falla.

`MailModule` elige con `useFactory` según `MAIL_PROVIDER`. Dos reglas de degradación:

- `MAIL_PROVIDER=log` fuerza el log: es lo que usan el desarrollo y el job E2E de CI.
- Con `MAIL_PROVIDER=resend` pero sin `RESEND_API_KEY`, `ResendMailService` delega en el log. Un
  entorno sin clave sigue siendo utilizable y el flujo se puede probar leyendo el enlace.

Ningún servicio de negocio conoce el proveedor: solo ve `MailService`.

### 3. Token propio en base de datos, no JWT

El enlace lleva 32 bytes aleatorios en `base64url`. La base guarda **solo el hash SHA-256**, la
caducidad y la marca de uso. Motivos frente a un JWT firmado:

- **Revocable:** pedir un enlace nuevo invalida los anteriores (`usedAt` en los tokens vivos del
  usuario). Un JWT no se puede invalidar sin una lista de revocación, que es la tabla que se evita.
- **Uso único real:** el consumo es un `updateMany` condicionado a `usedAt: null`. Dos peticiones
  simultáneas con el mismo token: solo una obtiene `count === 1`, la otra recibe 400. Con un JWT
  habría que repetir la misma comprobación en base.
- **Sin secreto de firma adicional:** el token no se puede verificar sin la fila, así que no hay
  clave que rotar ni caducidad que confiar solo al reloj del cliente.

`PasswordResetToken` es una **tabla global de identidad**, sin `organization_id` y fuera de RLS: la
recuperación ocurre antes de saber a qué organización pertenece la sesión. Se documenta aquí para
que no se clasifique como olvido en una auditoría de RLS.

### 4. Respuesta neutra

`POST /auth/forgot-password` responde **204 siempre**: con cuenta, sin cuenta, inactiva o con
proveedor caído. La UI muestra el mismo texto en los cuatro casos. La única diferencia queda en la
auditoría (`auth.password_reset_requested` o `auth.password_reset_requested_unknown`, con hash del
correo y nunca el correo en claro).

### 5. Contexto de RLS en el reset

El flujo no tiene organización, y `audit_logs` está protegida con `FORCE ROW LEVEL SECURITY`
(ADR 046): insertar sin contexto falla. `PasswordResetService` envuelve `request` y `confirm` en
`unitOfWork.run({ userId: null, organizationId: null }, ...)`, igual que `AuthService.login`. La
política de `audit_logs` permite los eventos con `organization_id` nulo cuando el contexto es nulo,
que es exactamente este caso.

### 6. Sesiones revocadas al confirmar

Al fijar la contraseña nueva se revocan **todas** las sesiones del usuario
(`sessions.revokeAllForUser`). Si la cuenta estaba comprometida, el atacante pierde el acceso en el
mismo momento. El token se consume antes de cambiar la contraseña, así que un fallo posterior no
deja el enlace reutilizable.

## Consecuencias

- Dos variables nuevas obligatorias en el arranque: `MAIL_PROVIDER` y `MAIL_FROM`; `RESEND_API_KEY`
  es opcional y `PASSWORD_RESET_TTL_MINUTES` vale 30 por defecto. `WEB_ORIGIN` pasa a validarse con
  `z.url()` porque ahora se usa para construir un enlace que recibe el usuario.
- El log local y el de CI contienen el enlace de recuperación. Es aceptable en desarrollo y está
  asumido en el job E2E; en producción el transporte es Resend y el enlace no se registra.
- El endpoint está limitado con `@Throttle` para que no sirva de oráculo de existencia de cuentas
  ni de amplificador de correo.
- Verificado: 8 pruebas unitarias, 5 de integración contra PostgreSQL 17, 5 de Vitest en la web y
  5 E2E de Playwright en verde, más el flujo real por HTTP (solicitud 204, consumo 204, reuso 400,
  login con la clave nueva 200 y con la anterior 401).
- Pendiente: cambiar el proveedor de correo exige otra decisión; el plan gratuito de Resend limita
  a 100 correos diarios, suficiente para desarrollo y validación, no para producción con muchos
  usuarios.

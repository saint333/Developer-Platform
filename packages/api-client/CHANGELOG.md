# @saint333/api-client

## 0.4.0

### Minor Changes

- Añade los contratos de recuperación de contraseña (`/auth/forgot-password`, `/auth/reset-password`) y corrige los DTOs de categoría y producto: `description` y `price` vuelven a ser `string | null` y `number | null` en lugar de objetos vacíos.

## 0.3.0

### Minor Changes

- 415f540: Añade el contrato de sesión efectiva, la administración de la organización activa y las rutas de plataforma para organizaciones.

## 0.2.0

### Minor Changes

- b37e42c: Publicar artefactos compilados (`dist` + declaraciones) en lugar del código fuente, para que los paquetes puedan consumirse desde proyectos fuera del monorepo.

## 0.1.0

### Minor Changes

- 4721378: Añade el cliente API tipado generado desde el contrato OpenAPI de la API.

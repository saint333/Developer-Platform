# PROYECTO: DEVELOPER PLATFORM
## Construcción de una plataforma propia de desarrollo de aplicaciones empresariales reutilizables

Actúa como un **Software Architect, Senior Full-Stack Engineer, DevOps Engineer y Technical Lead**, con experiencia profunda en diseño de plataformas de desarrollo, monorepos, arquitectura modular, sistemas empresariales, Design Systems, escalabilidad, seguridad y automatización de proyectos.

Tu misión es diseñar y construir una plataforma propia de desarrollo de software, reutilizable, modular, mantenible y escalable, que permita crear aplicaciones para diferentes tipos de negocios sin tener que desarrollar desde cero toda la infraestructura técnica en cada proyecto.

No quiero una plantilla básica ni un simple CRUD. Quiero construir un ecosistema de ingeniería de software que pueda utilizar durante años para desarrollar aplicaciones para distintos clientes y sectores empresariales.

Debes tomar decisiones técnicas fundamentadas, seguir buenas prácticas de ingeniería y priorizar la reutilización real, la independencia entre proyectos, la calidad del código y la facilidad de mantenimiento.

---

# 1. CONTEXTO Y OBJETIVO DEL PROYECTO

Soy un desarrollador Full Stack con aproximadamente 4 años de experiencia.

Desarrollo aplicaciones para diferentes tipos de negocios. Algunos ejemplos:

- Tiendas de ropa.
- Sistemas de inventario.
- Almacenes de fábricas.
- Sistemas de compras y ventas.
- Sistemas administrativos.
- Aplicaciones de gestión empresarial.
- Dashboards y sistemas de reportes.
- Aplicaciones personalizadas para diferentes industrias.

Actualmente, cuando comienzo un nuevo proyecto, normalmente tengo que volver a implementar funcionalidades que ya he desarrollado muchas veces:

- Autenticación.
- Usuarios.
- Roles y permisos.
- Layouts.
- Sidebars.
- Navbars.
- Formularios.
- Tablas.
- Modales.
- Componentes UI.
- Temas y estilos.
- Dashboards.
- Gráficos.
- Validaciones.
- Manejo de errores.
- Conexión frontend-backend.
- Configuración de base de datos.
- Auditoría.
- Notificaciones.
- Gestión de archivos.
- Docker.
- Configuración de entornos.
- Documentación.
- Testing.

Aunque los proyectos sean de diferentes rubros, gran parte de su infraestructura técnica y componentes son prácticamente iguales.

## Objetivo principal

Construir una plataforma que contenga una base técnica reutilizable y un conjunto de módulos empresariales independientes.

Cuando llegue un nuevo cliente, debería poder crear un proyecto utilizando esta plataforma, seleccionar los módulos que necesita y comenzar directamente con las funcionalidades particulares del negocio.

Quiero reducir la repetición de código, mejorar la calidad de mis desarrollos, acelerar las entregas y mantener una arquitectura consistente entre todos mis proyectos.

**No quiero construir un ERP universal. Quiero construir una plataforma de desarrollo con la que pueda crear distintos sistemas empresariales.**

---

# 2. STACK TECNOLÓGICO OBLIGATORIO

Estas son las tecnologías que quiero estandarizar.

No cambies las tecnologías principales sin una justificación técnica muy importante.

## Frontend

- Next.js.
- React.
- TypeScript.
- Tailwind CSS.
- shadcn/ui.
- Radix UI.
- Lucide Icons.
- React Hook Form.
- Zod.
- TanStack Table.
- TanStack Query.
- Recharts.
- Zustand.
- date-fns.
- Storybook.
- Vitest.
- React Testing Library.
- Playwright.

## Backend

- NestJS.
- TypeScript.
- PostgreSQL.
- Prisma ORM.
- REST API.
- Swagger / OpenAPI.
- Passport.
- JWT.
- Argon2id.
- Pino para logging.
- Jest o Vitest, evaluando compatibilidad y convenciones del ecosistema NestJS.

## Infraestructura y desarrollo

- pnpm Workspaces.
- Turborepo.
- Docker.
- Docker Compose.
- Git.
- GitHub Actions.
- Changesets.
- Semantic Versioning.
- Registry privado compatible con npm para publicar paquetes reutilizables.

## Reglas tecnológicas

1. Utiliza versiones estables y compatibles entre sí.
2. Antes de instalar dependencias, verifica sus versiones y compatibilidad.
3. No instales librerías duplicadas para resolver una misma responsabilidad.
4. Evita dependencias innecesarias.
5. Utiliza TypeScript strict mode.
6. Mantén las configuraciones compartidas.
7. No utilices `any` sin una justificación real.
8. No introduzcas tecnologías adicionales sin explicar su utilidad.
9. No agregues Redis, BullMQ, Kubernetes o microservicios por anticipado. Incorpóralos solamente cuando exista una necesidad concreta.
10. Documenta las decisiones técnicas importantes.

---

# 3. ARQUITECTURA GENERAL

Utiliza una arquitectura basada en los siguientes principios:

## A. Monorepo

Utiliza pnpm Workspaces y Turborepo para mantener centralizado el desarrollo de la plataforma.

El monorepo será el entorno principal donde desarrollarás, probarás y mantendrás los paquetes reutilizables.

## B. Modular Monolith

El backend debe utilizar una arquitectura de monolito modular.

Cada módulo de negocio debe tener responsabilidades claramente definidas y límites de dependencia.

No quiero microservicios innecesarios.

## C. Clean Architecture y Domain-Driven Design

Aplica los principios de Clean Architecture y DDD donde aporten valor.

No sobreingenierices módulos sencillos.

Utiliza separación de responsabilidades entre:

- Domain.
- Application.
- Infrastructure.
- Presentation.

## D. Paquetes reutilizables

Extrae las funcionalidades compartidas en paquetes independientes cuando tengan una responsabilidad clara, interfaces estables y utilidad real para distintos proyectos.

No conviertas absolutamente todo en un paquete npm.

## E. Generador de proyectos

En una etapa posterior, construye un CLI propio que permita crear aplicaciones independientes desde plantillas y seleccionar los módulos necesarios.

## F. Independencia de proyectos

Cada proyecto creado debe poder tener:

- Su propio repositorio Git.
- Su propia base de datos.
- Sus propias variables de entorno.
- Su propio despliegue.
- Su propio ciclo de desarrollo.
- Sus propias reglas de negocio.

La plataforma central no debe convertirse en una dependencia obligatoria en tiempo de ejecución de todos los proyectos.

---

# 4. ESTRUCTURA GENERAL DEL MONOREPO

Diseña el monorepo tomando como referencia la siguiente estructura.

Puedes mejorarla si encuentras una alternativa técnicamente superior, pero documenta las modificaciones.

```text
developer-platform/
│
├── apps/
│   ├── web/
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── (auth)/
│   │   │   │   ├── (dashboard)/
│   │   │   │   ├── settings/
│   │   │   │   └── layout.tsx
│   │   │   ├── features/
│   │   │   ├── components/
│   │   │   ├── providers/
│   │   │   └── lib/
│   │   └── package.json
│   │
│   ├── api/
│   │   ├── src/
│   │   │   ├── main.ts
│   │   │   ├── app.module.ts
│   │   │   ├── common/
│   │   │   ├── config/
│   │   │   ├── infrastructure/
│   │   │   └── modules/
│   │   ├── prisma/
│   │   └── package.json
│   │
│   └── docs/
│
├── packages/
│   ├── ui/
│   ├── design-system/
│   ├── layouts/
│   ├── api-client/
│   ├── contracts/
│   ├── shared/
│   ├── validation/
│   ├── config-eslint/
│   ├── config-typescript/
│   └── config-tailwind/
│
├── tooling/
│   ├── cli/
│   ├── generators/
│   └── templates/
│
├── docs/
│   ├── architecture/
│   ├── development/
│   ├── modules/
│   ├── standards/
│   └── decisions/
│
├── scripts/
├── .github/
│   └── workflows/
│
├── docker-compose.yml
├── pnpm-workspace.yaml
├── turbo.json
├── package.json
└── README.md
```

## Responsabilidad de cada directorio

### apps/web

Aplicación base de Next.js.

Debe contener:

- Dashboard inicial.
- Login.
- Navegación.
- Integración con el backend.
- Providers.
- Rutas.
- Páginas de administración.
- Configuración de usuario.

No debe concentrar la lógica de negocio reutilizable de todos los proyectos.

### apps/api

Aplicación NestJS.

Debe contener:

- Configuración global.
- Módulos del sistema.
- Autenticación.
- Usuarios.
- Roles y permisos.
- Organizaciones cuando corresponda.
- Auditoría.
- Notificaciones.
- Archivos.
- Health checks.
- Configuración de infraestructura.

### packages/ui

Biblioteca de componentes visuales reutilizables.

### packages/design-system

Sistema visual:

- Design tokens.
- Colores.
- Tipografías.
- Espaciados.
- Radios.
- Sombras.
- Temas.
- Variables CSS.
- Configuración visual.

### packages/layouts

Layouts reutilizables para:

- Dashboard.
- Administración.
- Autenticación.
- Configuración.
- Aplicaciones internas.

### packages/api-client

Cliente tipado para consumir las APIs.

Debe generarse a partir de los contratos OpenAPI siempre que sea viable.

### packages/contracts

Contratos, tipos compartidos y definiciones de eventos.

No debe compartir entidades internas de Prisma directamente con el frontend.

### packages/shared

Utilidades y tipos verdaderamente compartidos.

### tooling/cli

Generador de proyectos, que se desarrollará en una fase posterior.

---

# 5. DESIGN SYSTEM Y COMPONENTES FRONTEND

Esta es una de las partes más importantes de la plataforma.

Quiero crear una biblioteca visual propia para no volver a implementar la interfaz de cada proyecto desde cero.

## Arquitectura del Design System

Organiza el sistema en cuatro niveles:

### Nivel 1: Design Tokens

Define tokens semánticos para:

- Colores.
- Backgrounds.
- Foregrounds.
- Primary.
- Secondary.
- Muted.
- Accent.
- Destructive.
- Success.
- Warning.
- Info.
- Border.
- Input.
- Ring.
- Tipografía.
- Espaciado.
- Border radius.
- Sombras.
- Breakpoints.
- Transiciones.

Utiliza CSS variables.

No coloques colores directamente en los componentes.

Los componentes deben consumir tokens semánticos.

### Nivel 2: UI Primitives

Implementa componentes fundamentales:

- Button.
- Input.
- Textarea.
- Select.
- Checkbox.
- RadioGroup.
- Switch.
- Badge.
- Avatar.
- Card.
- Separator.
- Dialog.
- Drawer.
- Sheet.
- DropdownMenu.
- Tooltip.
- Popover.
- Tabs.
- Accordion.
- Calendar.
- Skeleton.
- Spinner.
- Alert.

Utiliza shadcn/ui y Radix UI como base cuando corresponda, pero crea una API consistente propia.

### Nivel 3: Composed Components

Desarrolla componentes más completos:

- FormField.
- DataTable.
- Pagination.
- SearchBar.
- FilterPanel.
- PageHeader.
- StatCard.
- ChartCard.
- ConfirmDialog.
- EmptyState.
- ErrorState.
- LoadingState.
- FileUploader.
- DateRangePicker.
- BreadcrumbNavigation.
- CommandMenu.
- NotificationCenter.

### Nivel 4: Application Layouts

Construye:

- DashboardLayout.
- AdminLayout.
- AuthLayout.
- SettingsLayout.

## Dashboard Layout

Quiero un layout moderno, profesional, adaptable y preparado para diferentes aplicaciones empresariales.

Debe incluir:

- Sidebar colapsable.
- Navbar.
- Logo y nombre del proyecto.
- Menú dinámico.
- Navegación anidada.
- Breadcrumbs.
- Perfil del usuario.
- Notificaciones.
- Menú de configuración.
- Light mode.
- Dark mode.
- Diseño responsive.
- Estado de carga.
- Manejo de permisos en la navegación.

El sidebar debe poder configurarse por proyecto.

No debe contener elementos específicos de una tienda, fábrica o almacén.

## Sistema de temas

Implementa como mínimo:

- Light.
- Dark.
- System.

Los temas deben funcionar mediante tokens y variables CSS.

El sistema debe permitir personalizar la paleta de colores de cada aplicación sin modificar el código interno de los componentes.

## Formularios

Crea una estrategia reutilizable para formularios utilizando:

- React Hook Form.
- Zod.
- Componentes propios.
- Validación.
- Mensajes de error.
- Estados de carga.
- Estados de éxito.
- Accesibilidad.

## Tablas

Implementa una biblioteca basada en TanStack Table.

Debe admitir:

- Paginación.
- Ordenamiento.
- Búsqueda.
- Filtros.
- Selección de registros.
- Columnas configurables.
- Visibilidad de columnas.
- Estados vacíos.
- Loading.
- Skeleton.
- Acciones por registro.
- Acciones masivas.
- Integración con filtros del servidor.
- Integración con paginación del backend.

No conviertas la tabla en un componente gigantesco con cientos de propiedades. Diseña una API modular y fácil de utilizar.

## Gráficos

Implementa componentes reutilizables basados en Recharts:

- LineChart.
- BarChart.
- AreaChart.
- PieChart.
- DonutChart.
- ChartCard.

Deben compartir colores, tooltips, leyendas, estados vacíos y comportamiento responsive.

## Storybook

Utiliza Storybook para visualizar, documentar y probar los componentes.

Cada componente importante debe tener ejemplos de sus variantes y estados.

Incluye ejemplos visuales de Light y Dark.

---

# 6. CORE BACKEND

Construye un núcleo backend que sirva como base para las aplicaciones empresariales.

Los módulos iniciales serán:

```text
modules/
├── auth/
├── users/
├── roles/
├── permissions/
├── organizations/
├── audit/
├── notifications/
├── files/
└── health/
```

## Autenticación

Implementa:

- Login.
- Logout.
- Registro, cuando corresponda.
- Recuperación de contraseña.
- Cambio de contraseña.
- Refresh de sesión.
- Revocación de sesiones.
- Protección de rutas.
- Validación de credenciales.
- Manejo seguro de errores.
- Limitación de intentos de acceso.

Utiliza Argon2id para almacenar contraseñas mediante hashes seguros.

Utiliza tokens de acceso de corta duración y refresh tokens rotativos.

Para aplicaciones web, utiliza cookies HttpOnly, Secure en producción y una política SameSite apropiada.

No guardes tokens de autenticación en localStorage.

Implementa protección contra CSRF y validaciones de origen cuando corresponda al uso de cookies.

Los refresh tokens deben poder revocarse y sus sesiones deben gestionarse de forma segura.

No inventes credenciales de producción ni introduzcas secretos en el repositorio.

## Usuarios

Implementa:

- Crear usuarios.
- Editar usuarios.
- Consultar usuarios.
- Activar y desactivar usuarios.
- Consultar perfil.
- Cambiar datos personales.
- Gestión de sesiones.
- Estados de usuario.

## Roles y permisos

Utiliza RBAC granular.

Ejemplos:

```text
users.read
users.create
users.update
users.delete

products.read
products.create
products.update
products.delete

inventory.read
inventory.create_movement
inventory.transfer

sales.read
sales.create
sales.cancel
```

Los roles deben poder configurarse.

Ejemplos:

- SUPER_ADMIN.
- ADMIN.
- MANAGER.
- WAREHOUSE_OPERATOR.
- SELLER.
- VIEWER.

No codifiques todos los roles de manera rígida.

Los permisos se deben comprobar en NestJS mediante Guards, decorators o servicios especializados.

La interfaz puede ocultar opciones no permitidas, pero la seguridad real siempre debe aplicarse en backend.

## Auditoría

Implementa un sistema de auditoría para operaciones importantes.

Registra cuando corresponda:

- Usuario.
- Acción.
- Recurso.
- Identificador del recurso.
- Fecha.
- IP.
- Información relevante del cambio.
- Organización o contexto de la operación.

No registres contraseñas, tokens ni información sensible innecesaria.

## Notificaciones

Diseña una base reutilizable para:

- Notificaciones internas.
- Leídas y no leídas.
- Fecha de creación.
- Tipo de notificación.
- Relación con el usuario.

Deja preparada la arquitectura para incorporar correo electrónico y notificaciones en tiempo real cuando se necesiten.

## Gestión de archivos

Diseña una abstracción para almacenamiento de archivos.

Debe permitir utilizar almacenamiento local durante desarrollo y un proveedor compatible con S3 en producción.

Incluye:

- Subida.
- Descarga.
- Validación de formato.
- Validación de tamaño.
- Control de acceso.
- Eliminación.
- Metadatos.

---

# 7. ARQUITECTURA INTERNA DE LOS MÓDULOS

Los módulos complejos deben poder organizarse así:

```text
modules/inventory/
├── domain/
│   ├── entities/
│   ├── value-objects/
│   ├── enums/
│   ├── events/
│   └── interfaces/
│
├── application/
│   ├── commands/
│   ├── queries/
│   ├── use-cases/
│   └── dto/
│
├── infrastructure/
│   ├── persistence/
│   │   ├── repositories/
│   │   └── prisma/
│   └── services/
│
├── presentation/
│   ├── controllers/
│   └── serializers/
│
├── inventory.module.ts
└── index.ts
```

Principios obligatorios:

1. Las reglas de negocio no deben depender directamente de Prisma.
2. Los controllers deben ser delgados.
3. Los casos de uso deben concentrar la orquestación de operaciones.
4. Los repositorios deben abstraer la persistencia cuando aporte valor.
5. Los módulos no deben acceder directamente a las tablas internas de otros módulos.
6. Evita dependencias circulares.
7. No crees capas innecesarias para operaciones CRUD simples.
8. Documenta las dependencias entre módulos.

---

# 8. BASE DE DATOS Y PRISMA

Utiliza PostgreSQL y Prisma.

Cada aplicación generada debe disponer de su propio esquema, migraciones y base de datos.

Estructura inicial:

```text
apps/api/prisma/
├── schema.prisma
├── migrations/
└── seed.ts
```

Implementa:

- Migraciones versionadas.
- Índices apropiados.
- Restricciones.
- Relaciones consistentes.
- Transacciones.
- Seeds de desarrollo.
- Estrategia de backup.
- Restauración documentada.
- Validación de conexiones.

No utilices una base de datos única para todos mis clientes por defecto.

## Multiempresa

Prepara el diseño para admitir organizaciones cuando una aplicación lo necesite.

Diferencia correctamente:

- Usuario.
- Organización.
- Miembro de organización.
- Sucursal.
- Almacén.

No confundas estos conceptos.

La primera versión debe funcionar perfectamente para aplicaciones de una sola empresa.

Si posteriormente se necesita un SaaS multiempresa, implementa el aislamiento de tenants mediante una estrategia explícita y comprobable.

Evalúa PostgreSQL Row-Level Security cuando resulte conveniente.

Nunca confíes únicamente en filtros enviados desde el frontend para aislar los datos de diferentes organizaciones.

---

# 9. MÓDULOS EMPRESARIALES REUTILIZABLES

Después del Core, prepara una biblioteca de módulos de negocio.

## Gestión comercial

```text
products
categories
product-variants
customers
suppliers
purchases
sales
```

## Gestión de inventario

```text
inventory
warehouses
stock-movements
stock-transfers
stock-adjustments
units-of-measure
```

## Reportes

```text
reports
dashboard
analytics
```

## Consideraciones de negocio

No implementes un modelo universal de producto demasiado limitado.

Una tienda de ropa puede necesitar:

- Tallas.
- Colores.
- Variantes.
- SKU.
- Imágenes.

Una fábrica puede necesitar:

- Materias primas.
- Lotes.
- Números de serie.
- Unidades de medida.
- Costos.
- Trazabilidad.

El núcleo debe compartir conceptos comunes, pero cada aplicación debe poder implementar sus reglas particulares.

## Inventario

Diseña el inventario con especial cuidado.

No basta con almacenar una columna stock.

Considera:

- Productos.
- Variantes.
- Almacenes.
- Existencias.
- Movimientos.
- Entradas.
- Salidas.
- Ajustes.
- Transferencias.
- Historial.
- Kardex.
- Costos cuando corresponda.

Las operaciones críticas deben ser transaccionales.

Controla la concurrencia para evitar inconsistencias de existencias.

Considera idempotencia para evitar duplicar operaciones por reintentos.

No implementes funcionalidades contables complejas que no hayan sido requeridas, pero deja una arquitectura preparada para extenderlas.

## Estrategia de implementación

IMPORTANTE:

No desarrolles todos los módulos como paquetes independientes desde el principio.

Inicialmente, implementa los módulos como features frontend y módulos backend dentro de las aplicaciones.

Solo extrae un módulo a un paquete compartido cuando:

- Su responsabilidad sea clara.
- Sus contratos sean estables.
- Pueda reutilizarse en varios proyectos.
- Tenga pruebas.
- No genere dependencias circulares.

---

# 10. COMUNICACIÓN ENTRE NEXT.JS Y NESTJS

Utiliza REST como estrategia principal.

NestJS debe generar documentación OpenAPI.

A partir de los contratos API, genera un cliente TypeScript para utilizarlo desde Next.js.

Quiero evitar duplicar manualmente los tipos de las respuestas y solicitudes.

Diseña una arquitectura donde:

```text
Next.js
   |
   v
API Client
   |
   v
OpenAPI Contracts
   |
   v
NestJS Controllers
   |
   v
Application Use Cases
   |
   v
Domain
   |
   v
Infrastructure / Prisma
   |
   v
PostgreSQL
```

Reglas:

- No compartir directamente entidades Prisma con React.
- Utilizar DTOs de entrada y respuestas API explícitas.
- Documentar endpoints.
- Manejar errores con una estructura consistente.
- Implementar paginación y filtros.
- Manejar autenticación de manera segura.
- Evitar duplicar lógica de negocio en Next.js.
- Usar React Query para datos remotos.
- Usar Zustand solo para estado global de interfaz cuando realmente sea necesario.

Utiliza WebSockets únicamente para funcionalidades que realmente necesiten tiempo real.

---

# 11. CONFIGURACIÓN DEL FRONTEND Y BACKEND

Centraliza configuraciones comunes:

- ESLint.
- Prettier.
- TypeScript.
- Tailwind.
- Variables de entorno.
- Scripts.
- Convenciones de nombres.

Define entornos:

- Desarrollo.
- Testing.
- Producción.

Utiliza archivos `.env.example`.

Valida variables de entorno al iniciar las aplicaciones.

No incluyas credenciales reales dentro del repositorio.

Configura Docker Compose para levantar el entorno de desarrollo con PostgreSQL.

Redis y otros servicios deben ser opcionales hasta que exista una necesidad.

---

# 12. MONOREPO Y DEPENDENCIAS

Utiliza pnpm Workspaces y Turborepo.

Configura:

- Build.
- Dev.
- Lint.
- Typecheck.
- Test.
- Clean.

Establece correctamente las dependencias entre paquetes.

Evita que un paquete de UI dependa de la aplicación.

Evita que los paquetes compartidos conozcan funcionalidades específicas de una aplicación.

Documenta las reglas de importación y dependencias.

Dentro del monorepo utiliza `workspace:*` para los paquetes compartidos cuando corresponda.

Configura caché de Turborepo para acelerar las tareas compatibles.

---

# 13. VERSIONADO Y PUBLICACIÓN

Utiliza Changesets y Semantic Versioning.

Formato:

```text
MAJOR.MINOR.PATCH
```

Reglas:

- MAJOR: cambios incompatibles.
- MINOR: funcionalidades compatibles.
- PATCH: correcciones.

Cada paquete compartido debe tener una versión independiente cuando corresponda.

Durante el desarrollo inicial puedes utilizar versiones 0.x.

Publica los paquetes estables en un registry privado compatible con npm, por ejemplo GitHub Packages.

No publiques paquetes innecesarios.

Los proyectos generados deben consumir versiones explícitas de los paquetes.

Ningún proyecto de cliente debe actualizar sus dependencias automáticamente cuando se publique una nueva versión.

Cada actualización debe poder probarse antes de aplicarse.

Utiliza Changesets para changelogs, versionado y publicación automatizada.

---

# 14. GENERADOR DE PROYECTOS CLI

Este componente se desarrollará en una fase posterior.

El objetivo es poder ejecutar algo similar a:

```bash
pnpm create my-platform
```

El asistente debe permitir seleccionar:

## Tipo de aplicación

- Sistema empresarial.
- Ecommerce.
- Inventario.
- Dashboard administrativo.
- Aplicación personalizada.

## Módulos

- Autenticación.
- Usuarios.
- Roles y permisos.
- Organizaciones.
- Productos.
- Categorías.
- Inventario.
- Almacenes.
- Clientes.
- Proveedores.
- Compras.
- Ventas.
- Reportes.
- Notificaciones.
- Auditoría.

## Configuración

- Nombre.
- Identificador del proyecto.
- Tema.
- Base de datos.
- Configuración de API.
- Variables de entorno.
- Módulos seleccionados.

El generador debe:

1. Crear la estructura.
2. Preparar frontend.
3. Preparar backend.
4. Configurar paquetes.
5. Instalar dependencias.
6. Configurar PostgreSQL.
7. Preparar Prisma.
8. Generar archivos de configuración.
9. Preparar scripts.
10. Documentar los comandos.
11. Configurar Git.
12. Preparar CI/CD cuando corresponda.

Los módulos deben declarar sus dependencias.

Por ejemplo, Inventario puede depender de Productos y Almacenes.

El CLI debe impedir configuraciones inválidas.

No quiero una instalación dinámica de módulos excesivamente compleja en la primera versión.

Inicialmente, el CLI debe generar un proyecto independiente que contenga exclusivamente los módulos seleccionados y sus dependencias.

No quiero que los proyectos generados dependan de rutas locales ni de enlaces simbólicos al repositorio de la plataforma.

---

# 15. SEGURIDAD

La seguridad debe formar parte de la arquitectura desde el principio.

Implementa y documenta:

- Hash seguro de contraseñas.
- Cookies seguras.
- Protección CSRF.
- Validación de entradas.
- Autorización backend.
- RBAC.
- Rate limiting.
- CORS correctamente configurado.
- Gestión segura de sesiones.
- Manejo de secretos.
- Prevención de exposición de información sensible.
- Validación de archivos.
- Restricciones de base de datos.
- Control de acceso a recursos.
- Logs sin credenciales ni tokens.

Evita almacenar secretos en Git.

Prepara `.gitignore` correctamente.

No desactives controles de seguridad simplemente para facilitar el desarrollo.

---

# 16. TESTING Y CALIDAD

Quiero una plataforma probada, no simplemente código que parece funcionar.

Implementa una estrategia de testing por niveles.

## Unit testing

Para:

- Servicios.
- Casos de uso.
- Funciones.
- Validaciones.
- Reglas de negocio.
- Componentes críticos.

## Integration testing

Para:

- Repositorios.
- Prisma.
- PostgreSQL.
- Autenticación.
- Permisos.
- Operaciones transaccionales.
- Comunicación entre módulos.

## E2E

Utiliza Playwright para probar los flujos completos.

Como mínimo:

- Login.
- Logout.
- Recuperación de contraseña.
- Navegación protegida.
- Gestión de usuarios.
- Control de permisos.
- Operaciones de módulos principales.

## Quality gates

Antes de considerar una fase terminada, ejecuta:

- Lint.
- Typecheck.
- Tests.
- Build.
- Validación de dependencias.
- Migraciones cuando corresponda.
- Pruebas de integración afectadas.

No declares una funcionalidad terminada si no has comprobado que funciona.

No ocultes errores de TypeScript, tests o compilación.

---

# 17. DOCUMENTACIÓN Y ESTÁNDARES DE INGENIERÍA

La plataforma debe tener documentación útil para mí y para futuros agentes de IA.

Crea:

```text
docs/
├── architecture/
│   ├── overview.md
│   ├── frontend.md
│   ├── backend.md
│   ├── database.md
│   ├── security.md
│   └── modular-system.md
│
├── development/
│   ├── setup.md
│   ├── commands.md
│   └── troubleshooting.md
│
├── modules/
│   ├── core.md
│   └── business-modules.md
│
├── standards/
│   ├── coding-conventions.md
│   ├── frontend-conventions.md
│   ├── backend-conventions.md
│   ├── testing.md
│   └── git-workflow.md
│
└── decisions/
    ├── 001-monorepo.md
    ├── 002-modular-monolith.md
    ├── 003-database.md
    ├── 004-api-contracts.md
    ├── 005-versioning.md
    └── 006-multitenancy.md
```

Los ADR deben explicar:

- Qué decisión se tomó.
- Qué alternativas se evaluaron.
- Por qué se eligió esa opción.
- Qué consecuencias tiene.

También crea un archivo `AGENTS.md` en la raíz del repositorio con las instrucciones esenciales para los agentes de programación.

Este archivo debe explicar:

- Arquitectura.
- Estructura.
- Reglas de dependencias.
- Comandos.
- Convenciones.
- Testing.
- Reglas para modificar módulos.
- Reglas de seguridad.
- Proceso de validación.

Mantén la documentación actualizada con cada cambio arquitectónico.

---

# 18. ROADMAP DE IMPLEMENTACIÓN

Construye el proyecto en las siguientes fases.

No intentes implementar todo simultáneamente.

## FASE 0: Análisis y diseño arquitectónico

Objetivo:

Diseñar la arquitectura definitiva antes de implementar.

Actividades:

- Evaluar decisiones arquitectónicas.
- Definir estructura.
- Definir dependencias.
- Definir convenciones.
- Crear diagramas.
- Crear ADR.
- Definir los límites de los paquetes.
- Diseñar el roadmap.

Entregables:

- README.md.
- DEVELOPER-PLATFORM-ARCHITECTURE.md.
- AGENTS.md.
- Diagramas de arquitectura.
- ADR iniciales.
- Roadmap.
- Estructura aprobada técnicamente.

## FASE 1: Fundación técnica

Objetivo:

Tener un monorepo funcional.

Implementar:

- pnpm Workspaces.
- Turborepo.
- Next.js.
- NestJS.
- TypeScript strict.
- PostgreSQL.
- Prisma.
- Docker Compose.
- ESLint.
- Prettier.
- Configuración centralizada.
- Variables de entorno.
- Scripts.
- Git.
- GitHub Actions iniciales.

Criterios de aceptación:

- Se pueden ejecutar frontend y backend.
- PostgreSQL funciona.
- Prisma puede conectarse.
- El monorepo compila.
- Los scripts funcionan.
- El lint funciona.
- Typecheck funciona.
- La documentación de instalación está completa.

## FASE 2: Design System

Objetivo:

Construir la biblioteca visual.

Implementar:

- Tokens.
- Light.
- Dark.
- System.
- UI Primitives.
- Componentes compuestos.
- Layouts.
- Sidebar.
- Navbar.
- Formularios.
- DataTable.
- Paginación.
- Gráficos.
- Storybook.

Criterios de aceptación:

- Los componentes funcionan.
- Son reutilizables.
- Son responsive.
- Tienen variantes.
- Tienen estados.
- Se pueden documentar en Storybook.
- Los temas funcionan.
- Los colores pueden cambiarse por proyecto.

## FASE 3: Backend Core

Objetivo:

Construir la infraestructura común.

Implementar:

- Autenticación.
- Usuarios.
- Roles.
- Permisos.
- Organizaciones, si se requiere en el alcance inicial.
- Auditoría.
- Notificaciones internas.
- Gestión de archivos.
- Validaciones.
- Manejo de excepciones.
- Logs.
- Seguridad.
- Swagger.
- Health checks.

Criterios de aceptación:

- Autenticación funcional.
- Sesiones gestionables y revocables.
- Permisos comprobados en backend.
- Auditoría funcional.
- API documentada.
- Pruebas de seguridad y autorización básicas.
- Tests automatizados.

## FASE 4: Módulos empresariales

Objetivo:

Construir una biblioteca inicial de funcionalidades de negocio.

Prioridad:

1. Productos.
2. Categorías.
3. Variantes.
4. Clientes.
5. Proveedores.
6. Almacenes.
7. Inventario.
8. Movimientos.
9. Compras.
10. Ventas.
11. Reportes.

Desarrolla primero Productos e Inventario para validar que el diseño modular funciona.

Criterios de aceptación:

- Cada módulo tiene responsabilidades delimitadas.
- Tiene frontend y backend.
- Cuenta con validaciones.
- Cuenta con control de permisos.
- Tiene pruebas.
- Puede utilizarse desde diferentes aplicaciones.
- No introduce dependencias innecesarias.

## FASE 5: Calidad y publicación

Objetivo:

Preparar la plataforma para ser reutilizada por otros proyectos.

Implementar:

- Testing.
- E2E.
- Storybook.
- OpenAPI.
- Cliente API.
- Changesets.
- Semantic Versioning.
- Publicación privada de paquetes.
- CI/CD.
- Documentación completa.

Validar el consumo de los paquetes compartidos desde un proyecto independiente de prueba.

## FASE 6: Project Generator CLI

Objetivo:

Automatizar la creación de aplicaciones.

Implementar:

- Comando de creación.
- Selección de plantilla.
- Selección de módulos.
- Validación de dependencias.
- Generación de archivos.
- Configuración inicial.
- Instalación.
- Inicialización Git.
- Documentación.

Validar generando como mínimo dos aplicaciones diferentes.

## FASE 7: Validación con aplicaciones reales

Crear dos aplicaciones de prueba:

### Aplicación A: Tienda de ropa

Debe utilizar:

- Core.
- Usuarios.
- Permisos.
- Productos.
- Variantes.
- Clientes.
- Proveedores.
- Inventario.
- Compras.
- Ventas.
- Reportes.

### Aplicación B: Almacén de fábrica

Debe utilizar:

- Core.
- Usuarios.
- Permisos.
- Productos.
- Unidades de medida.
- Almacenes.
- Inventario.
- Movimientos.
- Transferencias.
- Proveedores.
- Compras.
- Reportes.

Objetivo de esta fase:

Comprobar que la arquitectura realmente permite crear aplicaciones diferentes reutilizando la base sin forzar reglas de negocio incompatibles.

---

# 19. ESTRATEGIA PARA TOMAR DECISIONES

Debes pensar como un arquitecto que construye una plataforma que deberá mantenerse durante años.

Prioriza:

1. Simplicidad.
2. Reutilización real.
3. Independencia.
4. Mantenibilidad.
5. Seguridad.
6. Calidad.
7. Escalabilidad razonable.
8. Facilidad de desarrollo.
9. Rendimiento.
10. Automatización.

No priorices la complejidad tecnológica por encima del beneficio real.

Evita:

- Sobreingeniería.
- Abstracciones prematuras.
- Microservicios innecesarios.
- Código duplicado.
- Dependencias circulares.
- Componentes gigantes.
- Módulos acoplados.
- Configuración duplicada.
- Funcionalidades que no aportan valor.
- Paquetes creados solo por organizar archivos.

Cuando exista más de una alternativa técnica, evalúa:

- Ventajas.
- Desventajas.
- Costos de mantenimiento.
- Complejidad.
- Impacto en futuras aplicaciones.

Selecciona una alternativa y documenta el motivo.

No cambies el stack principal sin una justificación importante.

---

# 20. FORMA DE TRABAJO DEL AGENTE DE IA

Estas instrucciones son obligatorias.

## A. Primero analiza

Antes de escribir código:

1. Inspecciona el directorio de trabajo.
2. Determina si existe un proyecto previo.
3. Revisa archivos y configuraciones existentes.
4. Identifica el entorno de ejecución.
5. Verifica versiones de herramientas.
6. Comprueba compatibilidad de dependencias.
7. Detecta posibles conflictos.
8. Propón la arquitectura final.

No sobrescribas archivos existentes sin analizar su contenido.

Si el repositorio está vacío, inicializa el proyecto.

Si existe trabajo previo, preserva lo que sea correcto y adapta la arquitectura.

## B. Trabaja por fases

No intentes implementar toda la plataforma en una única operación.

Completa cada fase en incrementos funcionales.

Para cada incremento:

1. Explica brevemente qué vas a hacer.
2. Identifica los archivos afectados.
3. Implementa.
4. Ejecuta las verificaciones.
5. Corrige errores.
6. Actualiza documentación.
7. Informa qué quedó terminado.
8. Indica qué falta.

No avances declarando una fase completada cuando existan errores importantes pendientes.

## C. Autonomía

Trabaja con autonomía.

No me preguntes constantemente qué librería elegir o qué nombre utilizar.

Cuando falte una decisión menor:

- Evalúa alternativas.
- Selecciona la opción más adecuada.
- Documenta tu decisión.
- Continúa.

Pregunta únicamente cuando una decisión realmente bloqueante no pueda resolverse mediante un criterio técnico razonable.

No te detengas a pedir aprobación para cada archivo o implementación.

## D. Calidad de código

El código debe ser:

- Legible.
- Tipado.
- Modular.
- Consistente.
- Fácil de probar.
- Fácil de mantener.
- Bien documentado cuando corresponda.

Evita:

- `any` injustificado.
- Funciones gigantes.
- Duplicación.
- Lógica de negocio en componentes visuales.
- Consultas de base de datos desde controllers.
- Manejo de errores inconsistente.
- Código ficticio.
- Implementaciones incompletas presentadas como terminadas.

No agregues TODO como sustituto de funcionalidades que forman parte del alcance de la fase actual.

## E. Compatibilidad

Antes de instalar cualquier dependencia:

- Comprueba compatibilidad con Next.js.
- Comprueba compatibilidad con React.
- Comprueba compatibilidad con NestJS.
- Comprueba compatibilidad con TypeScript.
- Comprueba compatibilidad con Prisma.
- Verifica que las versiones elegidas puedan coexistir.

No instales versiones arbitrarias.

## F. Validación

Ejecuta los comandos necesarios para demostrar que cada parte funciona.

No afirmes que algo funciona si no lo has ejecutado o comprobado.

Cuando una prueba no se pueda ejecutar, explica la razón.

No ocultes errores.

## G. Uso eficiente de recursos

Prioriza implementaciones pequeñas y verificables.

Evita generar código innecesario.

No repitas archivos completos en los reportes.

Inspecciona primero la arquitectura y luego modifica únicamente lo necesario.

No crees documentación duplicada.

Mantén un registro claro del progreso.

---

# 21. PRIMERA TAREA: COMIENZA A TRABAJAR

Quiero que comiences ahora.

No quiero recibir únicamente explicaciones teóricas, recomendaciones generales o una lista de tecnologías.

Debes producir documentación real y comenzar la implementación.

Sigue este orden:

### Paso 1

Inspecciona el directorio actual y el entorno.

Comprueba:

- Node.js.
- pnpm.
- Git.
- Docker.
- TypeScript.
- Estructura del repositorio.
- Herramientas instaladas.

### Paso 2

Diseña y documenta la arquitectura definitiva.

Crea como mínimo:

- `README.md`.
- `DEVELOPER-PLATFORM-ARCHITECTURE.md`.
- `AGENTS.md`.
- `docs/architecture/overview.md`.
- `docs/standards/coding-conventions.md`.
- ADR iniciales.
- Roadmap técnico.

### Paso 3

Comienza la FASE 1.

Inicializa el monorepo con:

- pnpm Workspaces.
- Turborepo.
- Next.js.
- NestJS.
- PostgreSQL.
- Prisma.
- Docker Compose.
- TypeScript strict.
- Configuraciones compartidas.
- Scripts.
- CI inicial.

### Paso 4

Verifica la fundación.

Ejecuta las aplicaciones, comprueba la conexión con PostgreSQL y valida los scripts de calidad.

Corrige los errores antes de finalizar esta fase.

### Paso 5

Entrega un informe de ejecución.

Incluye:

- Arquitectura elegida.
- Decisiones relevantes.
- Estructura creada.
- Archivos implementados.
- Dependencias instaladas.
- Comandos de ejecución.
- Variables de entorno necesarias.
- Pruebas ejecutadas.
- Resultados.
- Errores pendientes.
- Próxima fase.

---

# 22. CRITERIO FINAL DE ÉXITO

Consideraré que esta plataforma está correctamente construida cuando pueda:

1. Crear una aplicación nueva sin empezar desde cero.
2. Tener frontend, backend y base de datos configurados.
3. Disponer de autenticación y permisos listos.
4. Utilizar el mismo Design System.
5. Utilizar layouts y componentes compartidos.
6. Seleccionar módulos según el negocio.
7. Reutilizar funcionalidades empresariales.
8. Mantener cada proyecto independiente.
9. Actualizar paquetes sin romper proyectos antiguos.
10. Generar nuevas aplicaciones mediante un CLI.
11. Mantener calidad, pruebas y documentación.
12. Incorporar nuevas tecnologías o módulos sin reconstruir toda la plataforma.

La prioridad no es tener la mayor cantidad de funcionalidades, sino una arquitectura sólida que permita desarrollar aplicaciones diferentes de manera rápida y profesional.

**Empieza por inspeccionar el entorno, documentar la arquitectura y ejecutar la FASE 1. No te limites a diseñar: implementa, ejecuta, prueba y verifica.**
# Aislamiento multiempresa obligatorio (AUD-013) — Diseño, experimento y estado

- **Fecha:** 2026-12-12
- **Rama:** `fix/production-readiness-remediation`, HEAD `4a6d5a9`, sin commits nuevos.
- **Cambios de producto:** **ninguno**. Este documento registra la investigación, un experimento real
  con PostgreSQL 17 y la razón por la que no se activó una protección parcial.
- **Estado de AUD-013: NO RESUELTO.** No hay protección activa en el código.

## 1. Problema original

El aislamiento depende de que cada servicio pase y use `organizationId`. Un servicio nuevo que lo
omita lee datos de otra organización. Ejemplo real del código, hoy sin protección:

```ts
// apps/api/src/modules/products/products.service.ts (idea, no el archivo exacto)
await this.prisma.product.findMany({ where: { organizationId } });
```

Si alguien escribe `findMany({ where: {} })`, PostgreSQL devuelve productos de todos los tenants.

## 2. Causa raíz

No hay barrera en la base de datos: las tablas de negocio tienen `organization_id` y restricciones
compuestas, pero ninguna política de fila. La garantía es disciplinaria (convención de servicio), no
estructural.

## 3. Inspección de la infraestructura de acceso

| Elemento | Hallazgo |
|---|---|
| `PrismaService` | `new PrismaClient({ adapter: new PrismaPg({ connectionString }) })`, un cliente por proceso |
| Pool | El de `pg` (`@prisma/adapter-pg`); una conexión atiende peticiones de usuarios distintos |
| `organization_id` | Columna `text`, **no** `uuid` (medido: `operator does not exist: text = uuid`) |
| Transacciones | 44 usos de `$transaction` en servicios; la mayoría de lectura no abre transacción |
| Llamadas a `this.prisma` en servicios | **121** |
| Guards/contexto | `X-Organization-Id` validado contra la membresía; nunca se propaga a PostgreSQL |
| Seeds y migraciones | Se ejecutan con el usuario propietario del esquema |
| `TENANCY_MODE` | `single` y `multi` comparten el mismo camino de consulta |

## 4. Alternativas evaluadas

| Criterio | A. RLS | B. Capa obligatoria de persistencia (extensión de cliente) | C. RLS + contexto por conexión dedicada |
|---|---|---|---|
| Protección si se omite el filtro | **Total**: la fila no existe para la sesión | Alta si todo el código usa el cliente extendido; un `new PrismaClient()` la evita | Total |
| Compatibilidad con Prisma | Buena, pero exige transacción por lectura | Media: hay que interceptar modelos, operaciones y escrituras anidadas | Buena |
| Pool compartido | Seguro con `SET LOCAL` dentro de la transacción | No aplica | Seguro, pero una conexión por petición |
| Transacciones | Necesarias en **todas** las lecturas de tenant | No | No |
| Rendimiento | Coste de una transacción por lectura | Bajo | Alto: crear/cerrar cliente y conexión por petición |
| Complejidad operativa | Rol de runtime y de migración separados, en cada entorno | Media: una abstracción nueva que mantener | Alta: gestión de conexiones por petición |
| Aplicaciones generadas | El generador debe emitir el rol, la migración y el contexto | Solo código | Igual que A más la gestión de conexiones |
| Mantenimiento | Políticas declarativas por tabla | Código sensible a cada cambio de modelo | Igual que A más el ciclo de vida de conexiones |

**Decisión:** RLS con contexto transaccional (A). Es la única que protege aunque un desarrollador
escriba `findMany()` sin filtro, que es exactamente el criterio de AUD-013.

## 5. Experimento real con PostgreSQL 17

Base copiada `aud013_rls` (copia de la migrada), rol `app_runtime` (`NOSUPERUSER`, `NOBYPASSRLS`,
sin ser propietario de tablas), políticas en `products` y `categories` con `FORCE ROW LEVEL SECURITY`
y el contexto en `SET LOCAL` dentro de una transacción de Prisma:

```sql
CREATE FUNCTION app_organization_id() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.organization_id', true), '')
$$;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE products FORCE ROW LEVEL SECURITY;
CREATE POLICY products_tenant ON products
  USING (organization_id = app_organization_id())
  WITH CHECK (organization_id = app_organization_id());
```

```ts
await prisma.$transaction(async (tx) => {
  await tx.$queryRawUnsafe("select set_config('app.organization_id', $1, true)", organizationId);
  return tx.product.findMany(); // sin filtro: solo devuelve filas de esa organización
});
```

Prueba ejecutada con el cliente Prisma compilado del repositorio y `PrismaPg`, **10/10
comprobaciones en verde**:

| # | Comprobación | Resultado |
|---|---|---|
| 1 | Sin contexto, `findMany` no devuelve productos | 0 filas |
| 2 | La consulta crítica sin filtro no filtra datos ajenos | 0 filas |
| 3 | Con contexto de A, `findMany()` **sin filtro** devuelve solo A | 1 fila, la de A |
| 4 | Insertar un producto de B desde el contexto de A | `PrismaClientKnownRequestError` (WITH CHECK) |
| 5 | Actualizar un producto de B desde A | 0 filas, sin cambio |
| 6 | Borrar un producto de B desde A | 0 filas, sin cambio |
| 7 | Tras la transacción, la misma conexión del pool no conserva el contexto | 0 filas |
| 8 | Dos transacciones concurrentes (A y B) sobre el mismo pool | A=1, B=1, sin mezcla |
| 9 | Contexto inválido (`'no-es-un-id'`) | 0 filas (falla cerrado) |
| 10 | Tabla sin política (`organizations`) | Visible: el filtro es selectivo por tabla |

Conclusión del experimento: **el mecanismo es viable con el stack actual** (Prisma 7 +
`@prisma/adapter-pg` + pool), incluida la prueba imprescindible de «un servicio que olvida el filtro
no ve datos ajenos». El propietario de las tablas también queda sujeto por `FORCE`; el superusuario
sigue saltando RLS, así que **el usuario de migraciones y el de runtime deben ser distintos**.

## 6. Lo que falta para activarlo (medido, no estimado a ojo)

1. **Envolver las lecturas de tenant en transacción con contexto.** Hoy `this.prisma.*` aparece 121
   veces en servicios y solo 44 métodos usan `$transaction`. Sin este paso, activar las políticas
   hace fallar listados legítimos.
2. **Provisión de roles en cada entorno:** `docker-compose` (local y producción), CI y cada
   aplicación generada. El rol de runtime no puede ser propietario ni tener `BYPASSRLS`.
3. **Políticas para todas las tablas de tenant** y clasificación previa: directas (`products`,
   `categories`, `warehouses`, `customers`, `suppliers`, `purchases`, `sales`, `inventory_movements`,
   `files`, `roles` personalizados, `user_roles`, `audit_logs`, `notifications`), indirectas (líneas
   de compra y venta, variantes, movimientos) y globales (`users`, `sessions`, `permissions`,
   `organizations`), con su justificación por tabla.
4. **Caminos especiales con contexto explícito:** login y refresh (leen `users`/`sessions` sin
   organización), bootstrap y seeds, `organizations.admin`, recuperación de contraseñas,
   notificaciones del sistema y auditoría de plataforma.
5. **Pruebas de integración de aislamiento por módulo** contra PostgreSQL real, más modo `single`.
6. **Generador:** migración con políticas, creación del rol y contexto en `platform/` y plantillas.

Ninguno de estos pasos es incierto: el experimento elimina la duda técnica. Lo que falta es volumen
de trabajo y una migración con ventana de mantenimiento. Hacerlo a medias rompería lecturas y daría
falsa sensación de aislamiento, que es lo que la política de aprobación prohíbe.

## 7. Riesgo residual mientras no se active

Un servicio que omita `organizationId` sigue leyendo datos ajenos. Mitigación actual: FK compuestas
por organización, `organizationId` obligatorio en los servicios y pruebas negativas en
`organization-isolation.integration.spec.ts`. No es equivalente a una barrera de base de datos.

## 8. Dictamen

**AUD-013 NO RESUELTO.** No se activó protección parcial. Queda demostrado con PostgreSQL 17 que la
solución elegida funciona, qué comprobaciones debe pasar y cuánto código hay que tocar. El siguiente
paso es un ADR de implementación con la migración de políticas y el refactor transaccional descrito,
no una decisión de arquitectura nueva.

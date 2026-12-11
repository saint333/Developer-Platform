# 040 — Restauración verificable de backups antes de una migración destructiva

## Contexto

Hasta v0.1.0 el CLI aceptaba un backup y comprobaba su legibilidad con `pg_restore --list`, pero no demostraba que pudiera restaurarse. `upgrade --allow-destructive` podía, por tanto, autorizar una migración destructiva con una copia que no servía para recuperar la base. AUD-005 quedó Parcial.

## Decisión

1. Todo backup con formato reconocido se verifica **restaurándolo** en una base temporal aislada
   (`saint333_verify_<hex>`) del mismo servidor indicado por `--database-url` o `DATABASE_URL`.
2. La verificación crea la base, restaura, valida que existen tablas y `_prisma_migrations`, y
   elimina la base con `DROP DATABASE ... WITH (FORCE)` en `finally`. Nunca toca la base original.
3. Formatos: custom y tar (`pg_restore`), directorio (`pg_restore --format=directory`) y SQL plano
   (`psql -f`). SQL plano se restaura con `ON_ERROR_STOP=1` porque `pg_dump` no incluye una marca
   de fin verificable.
4. Backend: herramientas nativas (`pg_restore`, `psql`) o Docker (`postgres:17-alpine`) con el
   archivo montado en solo lectura y `host.docker.internal` para alcanzar PostgreSQL local.
   Sin backend disponible la verificación falla; no se declara verificada.
5. `verifyBackupByRestore` distingue copia ilegible (`ok:false`) de copia legible pero no
   restaurable (`ok:true`, `restoreVerified:false`). La evidencia (`backend`, `database`, `tables`,
   `migrations`, `cleanedUp`) se muestra y se incluye en `--json`.
6. `upgrade` verifica por defecto antes de una migración destructiva. `--allow-destructive` sigue
   siendo autorización consciente del riesgo, **no** una verificación ficticia: el mensaje indica
   si la copia se restauró o si solo se autorizó sin restauración verificada.
7. `saint333 verify-backup --backup <archivo> [--database-url <url>] [--json]` permite verificar sin
   ejecutar un upgrade. Sale con código 6 si la copia no se restaura.

## Alternativas descartadas

- Mantener solo `pg_restore --list`: detecta corrupción de cabecera, no errores de restauración,
  dependencias ni datos faltantes.
- Restaurar sobre la base original: destructivo y no aislado.
- Declarar verificado cuando no hay herramientas: habría repetido el defecto auditado.

## Consecuencias

- La verificación requiere permisos de `CREATEDB` o Docker; si faltan, el upgrade destructivo se
  bloquea, que es el comportamiento seguro.
- El CI `upgrade-app` genera un dump real, ejecuta `verify-backup`, comprueba `restoreVerified`,
  `cleanedUp`, tablas y migraciones, y verifica que no quedan bases `saint333_verify_%`.
- Restaurar SQL plano no valida el contenido semántico más allá de que `psql` termine sin error y
  existan tablas y migraciones.

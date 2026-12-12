# Retirada de módulos de una aplicación generada

**Estado:** política definida; `upgrade` no elimina módulos (AUD-025).

Una aplicación generada es independiente: sus tablas pueden contener datos reales y su código puede
estar personalizado. Quitar un módulo cambia el esquema, los permisos, la navegación y archivos
gestionados a la vez, y no existe un rollback seguro de datos. Por eso **`upgrade` no soporta
retirar módulos**: si `platform.config.json` deja de incluir un módulo, el comando falla en vez de
borrar tablas, código o datos de forma implícita.

## Procedimiento manual permitido

1. **Inventariar.** Localizar tablas, relaciones, permisos, rutas, navegación, archivos y pruebas del
   módulo. Comprobar qué otros módulos dependen de él (`pnpm --filter create-saintstack-app exec ...`
   no aplica: usar el catálogo y `platform.config.json`).
2. **Congelar.** Detener escrituras del módulo y hacer un backup verificable (formato custom y
   `pg_restore --list`) de la base de la aplicación.
3. **Exportar.** Si los datos deben conservarse, exportarlos a un esquema/tabla de archivo antes de
   tocar el esquema.
4. **Retirar en dos pasos.** Primero dejar de exponer rutas, permisos y navegación; desplegar y
   verificar que nada los usa. Después crear una migración nueva que elimine tablas/columnas, nunca
   editando migraciones ya aplicadas.
5. **Limpiar.** Eliminar archivos del módulo solo después de la migración y de comprobar que no hay
   personalizaciones. Actualizar el lock y la configuración en el mismo cambio.
6. **Verificar.** Ejecutar typecheck, tests, build y un smoke de la aplicación; comprobar que los
   módulos restantes siguen funcionando y que el aislamiento por organización se mantiene.

## Lo que no se hace

- No se borran tablas ni datos automáticamente.
- No se eliminan archivos `user-owned`.
- No se reescriben migraciones históricas.
- No se declara la retirada como soportada hasta que exista una prueba de extremo a extremo con
  datos reales y restauración verificada.

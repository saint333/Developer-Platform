/**
 * Loader de Node que convierte las importaciones .css en módulos vacíos.
 * Permite comprobar la resolución ESM de paquetes que, como @saint333/ui,
 * importan CSS y están pensados para un bundler. No ejecuta ni valida estilos.
 */
export async function resolve(specifier, context, next) {
  const result = await next(specifier, context);
  if (result.url.endsWith(".css")) {
    return { ...result, format: "module" };
  }
  return result;
}

export async function load(url, context, next) {
  if (url.endsWith(".css")) {
    return { format: "module", source: "export {};", shortCircuit: true };
  }
  return next(url, context);
}

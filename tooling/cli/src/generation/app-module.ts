import { GenerationError } from "./paths.js";

/**
 * `AppModule` generado: conserva la configuración real de logger, throttling, Prisma y seguridad
 * y sustituye la lista de módulos de negocio por la composición resuelta, en su orden.
 */

export interface NestModuleEntry {
  readonly id: string;
  readonly className: string;
  /** Import relativo a `src`, por ejemplo `./modules/productos`. */
  readonly importPath: string;
}

export function transformAppModule(source: string, modules: readonly NestModuleEntry[]): string {
  const eol = source.includes("\r\n") ? "\r\n" : "\n";
  const anchor = 'import { SecurityModule } from "./common/security/security.module";';
  if (!source.includes(anchor)) {
    throw new GenerationError(["app.module.ts no importa SecurityModule; no se puede componer."]);
  }
  const arrayPattern = /( {4}PrismaModule,\r?\n {4}SecurityModule,\r?\n)([\s\S]*?)(\r?\n {2}\],)/;
  if (!arrayPattern.test(source)) {
    throw new GenerationError([
      "app.module.ts no tiene la lista de módulos esperada (PrismaModule, SecurityModule, ...).",
    ]);
  }

  const withoutModuleImports = source.replace(/^import \{ \w+ \} from "\.\/modules\/[^"]+";\r?\n/gm, "");
  const importLines = modules
    .map((module) => `import { ${module.className} } from "${module.importPath}";`)
    .join(eol);
  const withImports = withoutModuleImports.replace(anchor, `${anchor}${eol}${importLines}`);
  const registry = modules.map((module) => `    ${module.className},`).join(eol);
  return withImports.replace(arrayPattern, `$1${registry}$3`);
}

/** Ruta de import de un módulo NestJS a partir de sus archivos declarados. */
export function nestModuleImportPath(moduleId: string, files: readonly string[]): string {
  const prefix = `apps/api/src/modules/${moduleId}/`;
  const index = files.find((file) => file === `${prefix}index.ts`);
  if (index) {
    return `./modules/${moduleId}`;
  }
  const moduleFile = files.find((file) => file === `${prefix}${moduleId}.module.ts`);
  if (moduleFile) {
    return `./modules/${moduleId}/${moduleId}.module`;
  }
  throw new GenerationError([
    `El módulo ${moduleId} no declara un archivo de entrada (index.ts o ${moduleId}.module.ts).`,
  ]);
}

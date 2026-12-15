import { PLATFORM_RLS_MIGRATION } from "@saint333/module-catalog";
import { GenerationError } from "./paths.js";
import { primaryTable, referencedTables, splitSqlStatements } from "./migrations.js";

/**
 * RLS multiempresa en las aplicaciones generadas (ADR 046).
 *
 * La migración de RLS de la plataforma es la **única fuente** del SQL: aquí no se reescribe ninguna
 * política. Se divide en dos clases de migración para que el proyecto generado las reciba filtradas
 * por su composición y con nombres estables (ADR 037):
 *
 * - `<base>_rls_context`: esquema `app` y funciones `current_org`/`current_user`. No depende de
 *   ninguna tabla, así que siempre se incluye.
 * - `<base>_rls_<módulo>`: las sentencias de cada tabla, atribuidas al módulo que la declara. Una
 *   composición nueva añade su migración y nunca reescribe las existentes; una tabla ausente no deja
 *   sentencias huérfanas que romperían `migrate deploy`.
 */

/**
 * Marca temporal de la migración de RLS en la plataforma (`apps/api/prisma/migrations`). Vive en el
 * catálogo porque el paquete publicado debe incluir ese archivo (ADR 038).
 */
export const RLS_MIGRATION_SOURCE = PLATFORM_RLS_MIGRATION;

const RLS_CONTEXT_MIGRATION = "20261213090000_rls_context";
const RLS_POLICIES_PREFIX = "20261213090001_rls";

export interface RlsCompositionOptions {
  /** SQL de la migración de RLS de la plataforma. */
  readonly sql: string;
  /** Todas las tablas del esquema de la plataforma, para reconocer identificadores. */
  readonly knownTables: ReadonlySet<string>;
  /** Tablas del esquema compuesto: solo estas reciben políticas. */
  readonly composedTables: ReadonlySet<string>;
  /** Tabla → módulo que la declara. */
  readonly tableModules: ReadonlyMap<string, string>;
  /** Orden global determinista de los módulos. */
  readonly moduleOrder: readonly string[];
  /** Módulos de la composición. */
  readonly modules: ReadonlySet<string>;
}

export interface RlsMigrationFile {
  readonly name: string;
  readonly sql: string;
  readonly statements: number;
}

export interface RlsComposition {
  readonly files: readonly RlsMigrationFile[];
  readonly warnings: readonly string[];
}

/**
 * Reparte el SQL de RLS entre el contexto y las políticas de cada módulo de la composición.
 *
 * - Sentencia sin tabla: contexto (esquema y funciones), siempre incluida.
 * - Sentencia con tablas: se incluye solo si **todas** sus tablas están en la composición; se
 *   atribuye al módulo de la tabla que modifica (`ALTER TABLE`, `CREATE POLICY`).
 * - Sentencia con una tabla fuera de la composición: se omite, porque la tabla no existe en el
 *   proyecto generado y `migrate deploy` fallaría.
 */
export function composeRlsMigrations(options: RlsCompositionOptions): RlsComposition {
  const order = new Map(options.moduleOrder.map((id, index) => [id, index]));
  const context: string[] = [];
  const byModule = new Map<string, string[]>();
  const issues: string[] = [];
  const warnings: string[] = [];

  for (const chunk of splitSqlStatements(options.sql)) {
    if (!chunk.terminated) {
      // Comentarios finales: viajan con el contexto.
      if (chunk.text.trim().length > 0) {
        context.push(chunk.text);
      }
      continue;
    }
    const tables = referencedTables(chunk.text, options.knownTables);
    if (tables.length === 0) {
      context.push(chunk.text);
      continue;
    }
    const outOfComposition = tables.filter((table) => !options.composedTables.has(table));
    if (outOfComposition.length > 0) {
      continue;
    }
    const primary = primaryTable(chunk.text, options.knownTables) ?? tables[0];
    const module = primary ? options.tableModules.get(primary) : undefined;
    if (!module) {
      issues.push(
        `La migración de RLS toca la tabla "${String(primary)}", que ningún manifiesto declara.`,
      );
      continue;
    }
    if (!options.modules.has(module)) {
      continue;
    }
    const chunks = byModule.get(module) ?? [];
    chunks.push(chunk.text);
    byModule.set(module, chunks);
  }

  if (issues.length > 0) {
    throw new GenerationError(issues);
  }
  if (context.length === 0) {
    throw new GenerationError([
      "La migración de RLS no contiene el esquema app ni las funciones de contexto: revisa el origen.",
    ]);
  }

  const files: RlsMigrationFile[] = [
    {
      name: RLS_CONTEXT_MIGRATION,
      sql: `${context.join("\n\n")}\n`,
      statements: context.length,
    },
  ];
  const modules = [...byModule.keys()].sort(
    (left, right) => (order.get(left) ?? -1) - (order.get(right) ?? -1),
  );
  for (const module of modules) {
    const chunks = byModule.get(module) ?? [];
    files.push({
      name: `${RLS_POLICIES_PREFIX}_${module}`,
      sql: `${chunks.join("\n\n")}\n`,
      statements: chunks.length,
    });
  }
  if (modules.length === 0) {
    warnings.push(
      "La composición no incluye ninguna tabla con esquema multiempresa: solo se genera el contexto de RLS.",
    );
  }
  return { files, warnings };
}

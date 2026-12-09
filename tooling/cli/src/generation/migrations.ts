import { GenerationError } from "./paths.js";

/**
 * Composición de migraciones reales por módulos (FASE 4).
 *
 * Las migraciones del repositorio son SQL histórico escrito a mano. No se inventan migraciones a
 * partir de los modelos ni se copian enteras: se conservan las sentencias reales, en su orden, y
 * se descarta una sentencia completa cuando toca una tabla o un tipo que no pertenece a la
 * composición (por ejemplo, `ALTER TABLE "products" ...` en una aplicación sin productos).
 *
 * El filtrado es por sentencia, nunca por línea: una sentencia SQL es atómica y las claves
 * foráneas, los backfills y los índices se conservan o se descartan juntos.
 */

export interface MigrationSource {
  readonly name: string;
  readonly sql: string;
}

export interface ComposedMigration {
  readonly name: string;
  readonly sql: string;
  readonly statements: number;
  readonly skipped: number;
}

export interface ComposeMigrationsResult {
  readonly migrations: readonly ComposedMigration[];
  readonly createdTables: readonly string[];
  readonly warnings: readonly string[];
}

const CREATE_TABLE = /CREATE TABLE "([^"]+)"/g;
const CREATE_TYPE = /CREATE TYPE "([^"]+)"/;

interface StatementChunk {
  readonly text: string;
  readonly terminated: boolean;
}

/** Divide SQL en sentencias conservando comentarios y respetando cadenas y comentarios. */
export function splitSqlStatements(sql: string): StatementChunk[] {
  const chunks: StatementChunk[] = [];
  let buffer = "";
  let index = 0;

  const push = (terminated: boolean): void => {
    if (buffer.trim().length > 0) {
      chunks.push({ text: buffer.trim(), terminated });
    }
    buffer = "";
  };

  while (index < sql.length) {
    const char = sql[index] ?? "";
    const next = sql[index + 1] ?? "";

    if (char === "-" && next === "-") {
      const end = sql.indexOf("\n", index);
      const stop = end === -1 ? sql.length : end + 1;
      buffer += sql.slice(index, stop);
      index = stop;
      continue;
    }

    if (char === "/" && next === "*") {
      const end = sql.indexOf("*/", index + 2);
      const stop = end === -1 ? sql.length : end + 2;
      buffer += sql.slice(index, stop);
      index = stop;
      continue;
    }

    // Bloques `DO $$ ... $$` y funciones: el contenido es una cadena, no sentencias sueltas.
    if (char === "$") {
      const tag = /^\$([A-Za-z_]\w*)?\$/.exec(sql.slice(index))?.[0];
      if (tag) {
        const end = sql.indexOf(tag, index + tag.length);
        const stop = end === -1 ? sql.length : end + tag.length;
        buffer += sql.slice(index, stop);
        index = stop;
        continue;
      }
    }

    if (char === '"') {
      let cursor = index + 1;
      while (cursor < sql.length && sql[cursor] !== '"') {
        cursor += 1;
      }
      buffer += sql.slice(index, Math.min(cursor + 1, sql.length));
      index = cursor + 1;
      continue;
    }

    if (char === "'") {
      let cursor = index + 1;
      while (cursor < sql.length) {
        if (sql[cursor] === "'" && sql[cursor + 1] === "'") {
          cursor += 2;
          continue;
        }
        if (sql[cursor] === "'") {
          break;
        }
        cursor += 1;
      }
      buffer += sql.slice(index, Math.min(cursor + 1, sql.length));
      index = cursor + 1;
      continue;
    }

    if (char === ";") {
      buffer += char;
      push(true);
      index += 1;
      continue;
    }

    buffer += char;
    index += 1;
  }

  push(false);
  return chunks;
}

/**
 * Tablas a las que se refiere una sentencia. Además de las tablas citadas literalmente, reconoce
 * índices y restricciones por su nombre (`<tabla>_...`), que es la convención de Prisma: así
 * `DROP INDEX "product_variants_sku_key"` no sobrevive en una aplicación sin variantes.
 */
function referencedTables(text: string, knownTables: ReadonlySet<string>): string[] {
  const found = new Set<string>();
  for (const match of text.matchAll(/"([^"]+)"/g)) {
    const identifier = match[1];
    if (!identifier) {
      continue;
    }
    if (knownTables.has(identifier)) {
      found.add(identifier);
      continue;
    }
    for (const table of knownTables) {
      if (identifier.startsWith(`${table}_`)) {
        found.add(table);
        break;
      }
    }
  }
  return [...found];
}

/**
 * Filtra las migraciones declaradas por los módulos seleccionados.
 * - `knownTables`: todas las tablas del esquema completo (para reconocer referencias).
 * - `tables`: tablas del esquema compuesto.
 * - `enums`: enums del esquema compuesto.
 */
export function composeMigrations(
  sources: readonly MigrationSource[],
  options: {
    readonly knownTables: ReadonlySet<string>;
    readonly tables: ReadonlySet<string>;
    readonly enums: ReadonlySet<string>;
  },
): ComposeMigrationsResult {
  const issues: string[] = [];
  const warnings: string[] = [];
  const migrations: ComposedMigration[] = [];
  const created = new Set<string>();

  for (const source of sources) {
    const kept: string[] = [];
    let skipped = 0;
    let statements = 0;
    for (const chunk of splitSqlStatements(source.sql)) {
      if (!chunk.terminated) {
        // Comentario final sin sentencia: se conserva.
        kept.push(chunk.text);
        continue;
      }
      const typeName = CREATE_TYPE.exec(chunk.text)?.[1];
      if (typeName) {
        if (options.enums.has(typeName)) {
          kept.push(chunk.text);
        } else {
          skipped += 1;
        }
        continue;
      }
      const tables = referencedTables(chunk.text, options.knownTables);
      if (tables.some((table) => !options.tables.has(table))) {
        skipped += 1;
        continue;
      }
      for (const match of chunk.text.matchAll(CREATE_TABLE)) {
        if (match[1]) {
          created.add(match[1]);
        }
      }
      statements += 1;
      kept.push(chunk.text);
    }

    if (statements === 0) {
      warnings.push(`Migración ${source.name} sin sentencias aplicables: no se incluye.`);
      continue;
    }
    migrations.push({ name: source.name, sql: `${kept.join("\n\n")}\n`, statements, skipped });
  }

  for (const table of options.tables) {
    if (!created.has(table)) {
      issues.push(
        `La tabla "${table}" del esquema compuesto no la crea ninguna migración declarada: falta declarar la migración en el manifiesto.`,
      );
    }
  }
  for (const table of created) {
    if (!options.tables.has(table)) {
      issues.push(`La migración compuesta crea la tabla "${table}", que no está en el esquema.`);
    }
  }
  if (issues.length > 0) {
    throw new GenerationError(issues);
  }
  return { migrations, createdTables: [...created], warnings };
}

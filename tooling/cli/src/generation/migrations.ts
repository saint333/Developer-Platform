import { GenerationError } from "./paths.js";

/**
 * Composición de migraciones reales por módulos (FASE 4, corregido en FASE 6.1 / ADR 037).
 *
 * Las migraciones del repositorio son SQL histórico escrito a mano. Algunas tocan tablas de varios
 * módulos (`init_core`, `add_catalog`, `add_inventory`, `add_multi_tenancy`), así que filtrarlas
 * por composición producía el mismo nombre de migración con contenido distinto según los módulos
 * seleccionados. Eso rompe Prisma: una migración ya aplicada no se vuelve a ejecutar y la base
 * queda desalineada al añadir un módulo.
 *
 * La regla ahora es: **el contenido de una migración es estático**. Cada migración de origen se
 * divide en una migración por módulo propietario de sus sentencias, con un nombre determinista
 * (`<origen>_<NN>_<módulo>`). Una sentencia pertenece al módulo de la tabla que toca; si toca
 * varias, al módulo dependiente (el último en el orden global), que es el que declara la clave
 * foránea. Las migraciones de un solo módulo conservan su nombre original.
 *
 * El resultado es el mismo para cualquier composición: añadir un módulo añade sus migraciones y
 * nunca reescribe las que ya existen.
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
  /** Módulo propietario del contenido. */
  readonly module: string;
  /** Migración de origen en el repositorio. */
  readonly source: string;
}

export interface ComposeMigrationsResult {
  readonly migrations: readonly ComposedMigration[];
  readonly createdTables: readonly string[];
  readonly warnings: readonly string[];
}

export interface ComposeMigrationsOptions {
  /** Todas las tablas del esquema completo (para reconocer referencias). */
  readonly knownTables: ReadonlySet<string>;
  /** Tablas del esquema compuesto. */
  readonly tables: ReadonlySet<string>;
  /** Enums del esquema compuesto. */
  readonly enums: ReadonlySet<string>;
  /** Tabla → módulo que la declara. */
  readonly tableModules: ReadonlyMap<string, string>;
  /** Tipo enum de PostgreSQL → módulo que lo usa. */
  readonly enumModules: ReadonlyMap<string, string>;
  /** Orden global determinista de todos los módulos (dependencias antes que dependientes). */
  readonly moduleOrder: readonly string[];
  /** Módulos de la composición: solo se emiten sus migraciones. */
  readonly modules: ReadonlySet<string>;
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
 * `DROP INDEX "product_variants_sku_key"` se atribuye a `product_variants`.
 */
export function referencedTables(text: string, knownTables: ReadonlySet<string>): string[] {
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

interface MigrationPart {
  readonly module: string;
  readonly chunks: string[];
  readonly first: number;
  readonly creates: Set<string>;
  readonly references: Set<string>;
}

/** Módulo propietario de una sentencia que toca varias tablas: el último del orden global. */
function pickOwner(modules: readonly string[], order: ReadonlyMap<string, number>): string {
  return [...modules].sort((left, right) => (order.get(right) ?? -1) - (order.get(left) ?? -1))[0] as string;
}

/**
 * Tabla que la sentencia modifica directamente (`ALTER TABLE`, `UPDATE`, `CREATE/DROP TABLE`,
 * índice o restricción). Es la que manda para atribuir la sentencia: sus columnas tienen que
 * existir cuando se ejecuta, no las de la tabla referenciada.
 */
export function primaryTable(text: string, knownTables: ReadonlySet<string>): string | null {
  const patterns: readonly RegExp[] = [
    /ALTER\s+TABLE\s+"([^"]+)"/i,
    /UPDATE\s+"([^"]+)"/i,
    /CREATE\s+TABLE\s+"([^"]+)"/i,
    /CREATE\s+(?:UNIQUE\s+)?INDEX\s+"[^"]+"\s+ON\s+"([^"]+)"/i,
    /DROP\s+TABLE\s+"([^"]+)"/i,
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (match?.[1] && knownTables.has(match[1])) {
      return match[1];
    }
  }
  // Índices y restricciones sueltos: se reconocen por el prefijo de su tabla.
  for (const match of text.matchAll(/"([^"]+)"/g)) {
    const identifier = match[1];
    if (!identifier) {
      continue;
    }
    for (const table of knownTables) {
      if (identifier.startsWith(`${table}_`)) {
        return table;
      }
    }
  }
  return null;
}

/**
 * Ordena las partes de una migración: primero las que crean las tablas que otras referencian y,
 * entre las disponibles, la que aparece antes en el SQL original. Determinista.
 */
function orderParts(parts: readonly MigrationPart[]): MigrationPart[] {
  const remaining = new Set(parts);
  const ordered: MigrationPart[] = [];
  while (remaining.size > 0) {
    const ready = [...remaining].filter((part) =>
      [...remaining].every(
        (other) =>
          other === part ||
          ![...other.creates].some((table) => part.references.has(table)),
      ),
    );
    const next = (ready.length > 0 ? ready : [...remaining]).sort(
      (left, right) => left.first - right.first,
    )[0] as MigrationPart;
    ordered.push(next);
    remaining.delete(next);
  }
  return ordered;
}

function partName(source: string, index: number, total: number, module: string): string {
  if (total === 1) {
    return source;
  }
  return `${source}_${String(index + 1).padStart(2, "0")}_${module}`;
}

/**
 * Compone las migraciones declaradas por los módulos seleccionados.
 *
 * - Cada sentencia se atribuye al módulo de la tabla (o enum) que toca.
 * - Una sentencia que toca una tabla ausente de la composición se omite entera.
 * - Cada módulo recibe su propia migración, con nombre y contenido estables.
 * - Falla si el esquema compuesto tiene una tabla que ninguna migración crea.
 */
export function composeMigrations(
  sources: readonly MigrationSource[],
  options: ComposeMigrationsOptions,
): ComposeMigrationsResult {
  const issues: string[] = [];
  const warnings: string[] = [];
  const migrations: ComposedMigration[] = [];
  const created = new Set<string>();
  const order = new Map(options.moduleOrder.map((id, index) => [id, index]));

  for (const source of sources) {
    const parts = new Map<string, MigrationPart>();
    const pending: string[] = [];
    let position = 0;

    for (const chunk of splitSqlStatements(source.sql)) {
      if (!chunk.terminated) {
        // Comentario final sin sentencia: se conserva en la primera parte.
        pending.push(chunk.text);
        continue;
      }
      const current = position;
      position += 1;

      const typeName = CREATE_TYPE.exec(chunk.text)?.[1];
      let module: string | undefined;
      let references: string[] = [];

      if (typeName) {
        module = options.enumModules.get(typeName);
        if (!module) {
          issues.push(
            `La migración ${source.name} crea el tipo "${typeName}", que no usa ningún modelo del catálogo.`,
          );
          continue;
        }
      } else {
        references = referencedTables(chunk.text, options.knownTables);
        if (references.length === 0) {
          pending.push(chunk.text);
          continue;
        }
        const owners = [...new Set(references.map((table) => options.tableModules.get(table)))];
        if (owners.some((owner) => !owner)) {
          issues.push(
            `La migración ${source.name} toca tablas sin módulo propietario: ${references.join(", ")}.`,
          );
          continue;
        }
        const primary = primaryTable(chunk.text, options.knownTables);
        const primaryOwner = primary ? options.tableModules.get(primary) : undefined;
        module = primaryOwner ?? pickOwner(owners as string[], order);
      }

      const part = parts.get(module) ?? {
        module,
        chunks: [],
        first: current,
        creates: new Set<string>(),
        references: new Set<string>(),
      };
      part.chunks.push(chunk.text);
      for (const match of chunk.text.matchAll(CREATE_TABLE)) {
        if (match[1]) {
          part.creates.add(match[1]);
        }
      }
      for (const table of references) {
        part.references.add(table);
      }
      parts.set(module, part);
    }

    if (parts.size === 0) {
      warnings.push(`Migración ${source.name} sin sentencias aplicables: no se incluye.`);
      continue;
    }

    // El orden y los nombres se calculan sobre todas las partes de la migración, no solo sobre
    // las de la composición: así el mismo contenido conserva el mismo nombre en cualquier app.
    const ordered = orderParts([...parts.values()]);
    const firstPart = [...ordered].sort((left, right) => left.first - right.first)[0] as MigrationPart;
    if (pending.length > 0) {
      firstPart.chunks.unshift(...pending);
    }

    const included = ordered.filter((part) => options.modules.has(part.module));
    if (included.length === 0) {
      warnings.push(`Migración ${source.name} sin sentencias aplicables: no se incluye.`);
      continue;
    }
    const skipped = ordered
      .filter((part) => !options.modules.has(part.module))
      .reduce((total, part) => total + part.chunks.length, 0);

    ordered.forEach((part, index) => {
      if (!options.modules.has(part.module)) {
        return;
      }
      for (const table of part.creates) {
        created.add(table);
      }
      migrations.push({
        name: partName(source.name, index, ordered.length, part.module),
        sql: `${part.chunks.join("\n\n")}\n`,
        statements: part.chunks.length,
        skipped: part === included[0] ? skipped : 0,
        module: part.module,
        source: source.name,
      });
    });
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

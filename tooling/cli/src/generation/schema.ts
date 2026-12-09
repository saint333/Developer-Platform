import { GenerationError } from "./paths.js";

/**
 * Composición del esquema Prisma por módulos (FASE 4).
 *
 * El repositorio mantiene un único `schema.prisma` con todos los modelos. El generador no copia
 * esquemas completos ni inventa modelos: selecciona los bloques declarados por los módulos de la
 * composición, elimina las relaciones hacia modelos ausentes (solo las inversas, nunca una clave
 * foránea) y verifica que cada relación conserva sus dos lados.
 */

export interface PrismaField {
  readonly name: string;
  readonly type: string;
  readonly isList: boolean;
  readonly isOptional: boolean;
}

export interface PrismaModel {
  readonly name: string;
  readonly block: string;
  readonly fields: readonly PrismaField[];
  /** Nombre real de la tabla (`@@map`), o el del modelo si no existe. */
  readonly table: string;
}

export interface PrismaEnum {
  readonly name: string;
  readonly block: string;
  /** Nombre real del tipo en PostgreSQL (`@@map`), o el del enum si no existe. */
  readonly type: string;
}

export interface ParsedPrismaSchema {
  /** Cabecera con `generator` y `datasource`, sin modelos ni enums. */
  readonly header: string;
  /** Modelos y enums en el orden original del archivo. */
  readonly blocks: readonly { kind: "model" | "enum"; name: string; text: string }[];
  readonly models: ReadonlyMap<string, PrismaModel>;
  readonly enums: ReadonlyMap<string, PrismaEnum>;
}

const MODEL_START = /^model\s+([A-Za-z_]\w*)\s*\{/;
const ENUM_START = /^enum\s+([A-Za-z_]\w*)\s*\{/;
const FIELD_LINE = /^\s+([A-Za-z_]\w*)\s+([A-Za-z_][\w.]*)(\[\])?(\?)?/;
const BLOCK_MAP = /@@map\("([^"]+)"\)/;

function parseModel(name: string, lines: readonly string[]): PrismaModel {
  const fields: PrismaField[] = [];
  let table = name;
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("@@")) {
      const map = BLOCK_MAP.exec(trimmed);
      if (map?.[1]) {
        table = map[1];
      }
      continue;
    }
    if (trimmed.startsWith("//") || trimmed.length === 0) {
      continue;
    }
    const match = FIELD_LINE.exec(line);
    if (match?.[1] && match[2]) {
      fields.push({
        name: match[1],
        type: match[2],
        isList: match[3] === "[]",
        isOptional: match[4] === "?",
      });
    }
  }
  return { name, block: lines.join("\n"), fields, table };
}

/** Divide el archivo en cabecera y bloques, conservando los comentarios de cada bloque. */
export function parsePrismaSchema(source: string): ParsedPrismaSchema {
  const lines = source.split(/\r?\n/);
  const headerLines: string[] = [];
  const blocks: { kind: "model" | "enum"; name: string; text: string; lines: string[] }[] = [];
  let current: { kind: "model" | "enum"; name: string; lines: string[] } | null = null;
  let pendingComments: string[] = [];

  for (const line of lines) {
    if (current) {
      current.lines.push(line);
      if (line.trim() === "}") {
        blocks.push({ kind: current.kind, name: current.name, text: current.lines.join("\n"), lines: current.lines });
        current = null;
      }
      continue;
    }
    const model = MODEL_START.exec(line.trim());
    const enumeration = ENUM_START.exec(line.trim());
    if (model?.[1] || enumeration?.[1]) {
      const kind = model ? "model" : "enum";
      const name = model?.[1] ?? enumeration?.[1] ?? "";
      current = { kind, name, lines: [...pendingComments, line] };
      pendingComments = [];
      continue;
    }
    if (line.trimStart().startsWith("//") && blocks.length > 0) {
      pendingComments.push(line);
      continue;
    }
    if (pendingComments.length > 0) {
      // Comentarios pendientes antes de la cabecera (o entre bloques): no se pierden.
      if (blocks.length === 0) {
        headerLines.push(...pendingComments);
      }
      pendingComments = [];
    }
    headerLines.push(line);
  }

  if (current) {
    throw new GenerationError([`Bloque Prisma sin cerrar: ${current.kind} ${current.name}`]);
  }

  const models = new Map<string, PrismaModel>();
  const enums = new Map<string, PrismaEnum>();
  for (const block of blocks) {
    if (block.kind === "model") {
      models.set(block.name, parseModel(block.name, block.lines));
    } else {
      const map = BLOCK_MAP.exec(block.text);
      enums.set(block.name, { name: block.name, block: block.text, type: map?.[1] ?? block.name });
    }
  }

  return {
    header: headerLines.join("\n").trim(),
    blocks: blocks.map((block) => ({ kind: block.kind, name: block.name, text: block.text })),
    models,
    enums,
  };
}

export interface ComposePrismaResult {
  readonly schema: string;
  readonly models: readonly string[];
  readonly tables: readonly string[];
  /** Nombres de los tipos enum en PostgreSQL, tal como los crean las migraciones. */
  readonly enumTypes: readonly string[];
}

/**
 * Compone el esquema de la aplicación con los modelos de los módulos seleccionados.
 * Falla si una relación obligatoria apunta a un modelo ausente o si falta un lado inverso.
 */
export function composePrismaSchema(
  parsed: ParsedPrismaSchema,
  selectedModels: readonly string[],
): ComposePrismaResult {
  const issues: string[] = [];
  const selected = new Set(selectedModels);
  for (const name of selected) {
    if (!parsed.models.has(name)) {
      issues.push(`Modelo Prisma declarado inexistente: ${name}`);
    }
  }
  if (issues.length > 0) {
    throw new GenerationError(issues);
  }

  const keptFields = new Map<string, PrismaField[]>();
  const outputBlocks: string[] = [];
  const usedEnums = new Set<string>();
  const enumTypes = new Set<string>();
  const tables: string[] = [];

  for (const block of parsed.blocks) {
    if (block.kind === "enum") {
      // Los enums se emiten al final si algún modelo conservado los usa.
      continue;
    }
    if (!selected.has(block.name)) {
      continue;
    }
    const model = parsed.models.get(block.name);
    if (!model) {
      continue;
    }
    const fields: PrismaField[] = [];
    const keptLines: string[] = [];
    for (const line of block.text.split("\n")) {
      const field = model.fields.find((candidate) => candidate.name === line.trim().split(/\s+/)[0]);
      const referenced = field ? parsed.models.get(field.type) : undefined;
      if (field && referenced && !selected.has(field.type)) {
        if (field.isList) {
          // Lado inverso de una relación hacia un modelo no incluido: se omite.
          continue;
        }
        issues.push(
          `Relación incompleta en ${block.name}.${field.name}: apunta a ${field.type}, que no está en la composición.`,
        );
        continue;
      }
      keptLines.push(line);
      if (field) {
        fields.push(field);
        if (parsed.enums.has(field.type)) {
          usedEnums.add(field.type);
          enumTypes.add(parsed.enums.get(field.type)?.type ?? field.type);
        }
        const enumType = parsed.enums.get(field.type);
        if (!enumType && !referenced && /^[A-Z]/.test(field.type) && !isPrismaScalar(field.type)) {
          issues.push(
            `Tipo desconocido en ${block.name}.${field.name}: ${field.type} (¿enum o modelo no declarado?).`,
          );
        }
      }
    }

    // Verifica que cada relación conservada tiene su lado inverso en la composición.
    for (const field of fields) {
      const target = parsed.models.get(field.type);
      if (!target || !selected.has(field.type)) {
        continue;
      }
      const inverse = target.fields.some((candidate) => candidate.type === block.name);
      if (!inverse) {
        issues.push(
          `Relación sin lado inverso: ${block.name}.${field.name} → ${field.type} no tiene campo de vuelta.`,
        );
      }
    }

    keptFields.set(block.name, fields);
    tables.push(model.table);
    outputBlocks.push(keptLines.join("\n"));
  }

  if (issues.length > 0) {
    throw new GenerationError(issues);
  }

  for (const block of parsed.blocks) {
    if (block.kind === "enum" && usedEnums.has(block.name)) {
      outputBlocks.push(block.text);
    }
  }

  const generator = parsed.header.trim();
  const schema = [generator, ...outputBlocks].filter((part) => part.trim().length > 0).join("\n\n");
  return {
    schema: `${schema}\n`,
    models: [...keptFields.keys()],
    tables,
    enumTypes: [...enumTypes],
  };
}

const PRISMA_SCALARS = new Set([
  "String",
  "Boolean",
  "Int",
  "BigInt",
  "Float",
  "Decimal",
  "DateTime",
  "Json",
  "Bytes",
  "Unsupported",
]);

function isPrismaScalar(type: string): boolean {
  return PRISMA_SCALARS.has(type) || type.startsWith("Unsupported(");
}

import { splitSqlStatements } from "../generation/migrations.js";

/**
 * Clasificación conservadora de SQL de migraciones (AUD-004). No pretende ser un parser completo:
 * reconoce las operaciones conocidas, distingue escrituras de datos y, si no comprende una
 * sentencia, la marca como no clasificada para que exija autorización explícita. Un bloque `DO`
 * se inspecciona por dentro: un bloque que solo comprueba integridad es seguro, uno con SQL
 * dinámico o mutaciones no lo es.
 */
export type SqlRisk = "destructive" | "data" | "unclassified";

export interface SqlFinding {
  readonly label: string;
  readonly risk: SqlRisk;
  readonly statement: string;
}

const DESTRUCTIVE: readonly { readonly pattern: RegExp; readonly label: string }[] = [
  { pattern: /\bDROP\s+TABLE\b/i, label: "DROP TABLE" },
  { pattern: /\bDROP\s+SCHEMA\b/i, label: "DROP SCHEMA" },
  { pattern: /\bDROP\s+DATABASE\b/i, label: "DROP DATABASE" },
  { pattern: /\bDROP\s+COLUMN\b/i, label: "DROP COLUMN" },
  { pattern: /\bDROP\s+CONSTRAINT\b/i, label: "DROP CONSTRAINT" },
  { pattern: /\bDROP\s+INDEX\b/i, label: "DROP INDEX" },
  { pattern: /\bALTER\s+TABLE\b[\s\S]*?\bDROP\b/i, label: "ALTER TABLE ... DROP" },
  { pattern: /\bTRUNCATE\b/i, label: "TRUNCATE" },
  { pattern: /\bDELETE\s+FROM\b/i, label: "DELETE FROM" },
  {
    pattern: /\bALTER\s+(?:COLUMN\s+\S+\s+)?(?:SET\s+DATA\s+)?TYPE\b/i,
    label: "ALTER ... TYPE",
  },
  { pattern: /\bALTER\s+TYPE\b/i, label: "ALTER TYPE" },
  { pattern: /\bDROP\b[\s\S]*\bCASCADE\b/i, label: "DROP ... CASCADE" },
];

const DATA_WRITE: readonly { readonly pattern: RegExp; readonly label: string }[] = [
  { pattern: /^\s*UPDATE\b/i, label: "UPDATE de datos" },
  { pattern: /^\s*INSERT\s+INTO\b/i, label: "INSERT de datos" },
  { pattern: /^\s*DELETE\b/i, label: "DELETE de datos" },
  { pattern: /^\s*COPY\b/i, label: "COPY de datos" },
];

const SAFE_START =
  /^\s*(?:CREATE\s+(?:TABLE|(?:UNIQUE\s+)?INDEX|TYPE|EXTENSION|SCHEMA|VIEW|MATERIALIZED\s+VIEW|SEQUENCE)|ALTER\s+TABLE|COMMENT\s+ON|GRANT|REVOKE|SET\b|SELECT\b|ANALYZE\b|VACUUM\b|LOCK\s+TABLE|REFRESH\s+MATERIALIZED\s+VIEW)/i;

const DYNAMIC_SQL = /\b(?:EXECUTE|format\s*\(|EXEC\s*\()/i;

function firstLabel(statement: string): string {
  const word = statement
    .replace(/^[\s(]+/, "")
    .split(/\s+/)[0]
    ?.replace(/[^A-Za-z_]/g, "")
    .toUpperCase();
  return word && word.length > 0 ? word : "sentencia no clasificada";
}

function withoutLeadingComments(statement: string): string {
  return statement
    .replace(/^(?:\s*--[^\n]*(?:\n|$)|\s*\/\*[\s\S]*?\*\/)*/g, "")
    .trimStart();
}

function findingsFor(statement: string): SqlFinding[] {
  const findings: SqlFinding[] = [];
  const sql = withoutLeadingComments(statement);
  const add = (label: string, risk: SqlRisk): void => {
    findings.push({ label, risk, statement });
  };

  // Un bloque DO puede contener SQL dinámico o mutaciones: se revisa su interior completo.
  if (/\bDO\s+\$/i.test(sql)) {
    for (const { pattern, label } of DESTRUCTIVE) {
      if (pattern.test(sql)) {
        add(`DO: ${label}`, "destructive");
      }
    }
    const body = sql.replace(/^[\s\S]*?\bBEGIN\b/i, "");
    for (const { pattern, label } of DATA_WRITE) {
      if (pattern.test(body)) {
        add(`DO: ${label}`, "data");
      }
    }
    if (DYNAMIC_SQL.test(sql)) {
      add("DO con SQL dinámico", "unclassified");
    }
    if (findings.length === 0) {
      if (!/\bRAISE\b|\bSELECT\b|\bIF\b|\bDECLARE\b|\bBEGIN\b|\bEND\b/i.test(sql)) {
        add("DO no clasificable", "unclassified");
      }
    }
    return findings;
  }

  for (const { pattern, label } of DESTRUCTIVE) {
    if (pattern.test(sql)) {
      add(label, "destructive");
    }
  }
  if (findings.length > 0) {
    return findings;
  }

  for (const { pattern, label } of DATA_WRITE) {
    if (pattern.test(sql)) {
      add(label, "data");
    }
  }
  if (findings.length > 0) {
    return findings;
  }

  if (DYNAMIC_SQL.test(sql)) {
    add("SQL dinámico", "unclassified");
    return findings;
  }

  if (!SAFE_START.test(sql)) {
    add(firstLabel(sql), "unclassified");
  }
  return findings;
}

/** Hallazgos de un SQL, en orden de aparición. */
export function classifySql(sql: string): SqlFinding[] {
  return splitSqlStatements(sql)
    .filter((chunk) => chunk.terminated)
    .flatMap((chunk) => findingsFor(chunk.text));
}

/** Etiquetas únicas de las sentencias que exigen revisión o autorización. */
export function riskyStatements(sql: string): string[] {
  return [...new Set(classifySql(sql).map((finding) => finding.label))];
}

/** Compatibilidad con el nombre anterior del clasificador. */
export function destructiveStatements(sql: string): string[] {
  return riskyStatements(sql);
}

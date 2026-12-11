import { describe, expect, it } from "vitest";
import { formatDiffPlan, schemaStatements, type DiffPlan } from "./diff.js";

describe("schemaStatements", () => {
  it("separa sentencias, quita comentarios y normaliza espacios", () => {
    const sql = [
      "-- migración inicial",
      'CREATE TABLE "a" (',
      '  "id" UUID NOT NULL',
      ");",
      "",
      'ALTER TABLE "a" ADD COLUMN "b" TEXT;',
    ].join("\n");

    expect(schemaStatements(sql)).toEqual([
      'CREATE TABLE "a" ( "id" UUID NOT NULL );',
      'ALTER TABLE "a" ADD COLUMN "b" TEXT;',
    ]);
  });

  it("no cuenta los bloques DO de comprobación como cambios de esquema", () => {
    const sql = [
      'DO $$ BEGIN IF EXISTS (SELECT 1) THEN RAISE EXCEPTION \'x\'; END IF; END $$;',
      'CREATE INDEX "idx" ON "a"("b");',
    ].join("\n");

    expect(schemaStatements(sql)).toEqual(['CREATE INDEX "idx" ON "a"("b");']);
  });

  it("ignora fragmentos sin terminar", () => {
    expect(schemaStatements('CREATE TABLE "a" (')).toEqual([]);
  });
});

function plan(entries: DiffPlan["entries"], conflicts: string[] = []): DiffPlan {
  return { targetVersion: "0.2.0", entries, conflicts };
}

describe("formatDiffPlan", () => {
  it("resume cada sección y los conflictos", () => {
    const output = formatDiffPlan(
      plan(
        [
          { path: "apps/api/src/a.ts", kind: "apply" },
          { path: "apps/api/src/b.ts", kind: "delete" },
          { path: "apps/api/src/c.ts", kind: "keep-local" },
          { path: "apps/api/src/d.ts", kind: "conflict" },
        ],
        ["apps/api/src/d.ts"],
      ),
    );

    expect(output).toContain("Destino: plataforma 0.2.0");
    expect(output).toContain("1 a aplicar, 1 a eliminar, 1 conservados, 1 conflicto(s)");
    expect(output).toContain("Conflictos (decide tú; no se tocan solos):");
    expect(output).toContain("  - apps/api/src/d.ts");
    expect(output).toContain("Conservar tus cambios:");
  });

  it("indica cuando no hay diferencias", () => {
    expect(formatDiffPlan(plan([]))).toContain("ya está al día");
  });
});

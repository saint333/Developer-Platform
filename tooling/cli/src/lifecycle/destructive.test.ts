import { describe, expect, it } from "vitest";
import { classifySql, destructiveStatements } from "./destructive.js";

describe("classifySql", () => {
  it("no bloquea una migración de esquema segura", () => {
    expect(
      classifySql(
        'CREATE TABLE "demo" ("id" TEXT);\nALTER TABLE "demo" ADD COLUMN "name" TEXT;\nCREATE UNIQUE INDEX "demo_name_key" ON "demo"("name");\n',
      ),
    ).toEqual([]);
  });

  it("detecta DROP TABLE, DROP COLUMN, CONSTRAINT e INDEX", () => {
    expect(destructiveStatements('DROP TABLE "demo";')).toContain("DROP TABLE");
    expect(destructiveStatements('ALTER TABLE "demo" DROP COLUMN "x";')).toContain("DROP COLUMN");
    expect(destructiveStatements('ALTER TABLE "demo" DROP CONSTRAINT "demo_fk";')).toContain(
      "DROP CONSTRAINT",
    );
    expect(destructiveStatements('DROP INDEX "demo_name_key";')).toContain("DROP INDEX");
  });

  it("detecta TRUNCATE, DELETE y CASCADE", () => {
    expect(destructiveStatements('TRUNCATE "demo";')).toContain("TRUNCATE");
    expect(destructiveStatements('DELETE FROM "demo";')).toContain("DELETE FROM");
    expect(destructiveStatements('ALTER TABLE "demo" DROP COLUMN "x" CASCADE;')).toEqual(
      expect.arrayContaining(["DROP COLUMN", "DROP ... CASCADE"]),
    );
  });

  it("trata UPDATE e INSERT como escrituras de datos que requieren autorización", () => {
    const findings = classifySql('UPDATE "demo" SET "x" = 1 WHERE "id" = \'a\';\nINSERT INTO "demo" VALUES (1);\n');
    expect(findings.map((finding) => finding.risk)).toEqual(["data", "data"]);
  });

  it("reconoce un bloque DO de comprobación como seguro", () => {
    const sql = `DO $$
DECLARE missing BIGINT;
BEGIN
  SELECT COUNT(*) INTO missing FROM "demo" WHERE "id" IS NULL;
  IF missing > 0 THEN
    RAISE EXCEPTION 'fila sin id';
  END IF;
END $$;
`;
    expect(classifySql(sql)).toEqual([]);
  });

  it("marca como no clasificable un bloque DO con SQL dinámico", () => {
    const sql = `DO $$
BEGIN
  EXECUTE format('DROP TABLE %I', 'demo');
END $$;
`;
    const findings = classifySql(sql);
    expect(findings.some((finding) => finding.risk === "destructive")).toBe(true);
    expect(findings.some((finding) => finding.risk === "unclassified")).toBe(true);
  });

  it("marca como no clasificable una sentencia desconocida", () => {
    expect(classifySql("CALL procedimiento_desconocido();")).toEqual([
      expect.objectContaining({ risk: "unclassified", label: "CALL" }),
    ]);
  });
});

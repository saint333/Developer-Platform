import { describe, expect, it } from "vitest";
import { classifyMerge, classifyWithoutBase } from "./merge.js";

describe("classifyMerge", () => {
  it("sin cambios no hay nada que hacer", () => {
    expect(classifyMerge(null, null, null)).toBe("unchanged");
    expect(classifyMerge("a", "a", "a")).toBe("unchanged");
  });

  it("aplica los cambios de la plataforma si el desarrollador no tocó el archivo", () => {
    expect(classifyMerge("a", "a", "b")).toBe("apply");
    expect(classifyMerge(null, null, "a")).toBe("apply");
  });

  it("conserva el archivo cuando la plataforma no lo cambió", () => {
    expect(classifyMerge("a", "b", "a")).toBe("keep-local");
    expect(classifyMerge(null, "a", null)).toBe("keep-local");
  });

  it("reconoce un cambio ya aplicado en ambos lados", () => {
    expect(classifyMerge("a", "b", "b")).toBe("unchanged");
    expect(classifyMerge(null, "a", "a")).toBe("unchanged");
  });

  it("elimina el archivo que la plataforma ya no genera si nadie lo tocó", () => {
    expect(classifyMerge("a", "a", null)).toBe("delete");
  });

  it("respeta el borrado local cuando la plataforma no cambió nada", () => {
    expect(classifyMerge("a", null, null)).toBe("keep-deleted");
  });

  it("marca conflicto cuando ambos lados cambiaron de forma distinta", () => {
    expect(classifyMerge("a", "b", "c")).toBe("conflict");
    expect(classifyMerge(null, "a", "b")).toBe("conflict");
  });

  it("marca conflicto cuando se borró un archivo que la plataforma modificó", () => {
    expect(classifyMerge("a", null, "b")).toBe("conflict");
  });

  it("marca conflicto cuando se modificó un archivo que la plataforma eliminó", () => {
    expect(classifyMerge("a", "b", null)).toBe("conflict");
  });
});

describe("classifyWithoutBase", () => {
  it("sin ancestro solo hay coincidencia o conflicto", () => {
    expect(classifyWithoutBase("a", "a")).toBe("unchanged");
    expect(classifyWithoutBase(null, null)).toBe("unchanged");
    expect(classifyWithoutBase("a", "b")).toBe("conflict");
  });
});

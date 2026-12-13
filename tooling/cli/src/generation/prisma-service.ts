import { GenerationError } from "./paths.js";

/**
 * Adapta el facade de Prisma a la composición (ADR 046).
 *
 * `prisma.service.ts` declara un `get` por modelo porque el tipo del delegado sale del cliente
 * generado. Un proyecto sin el módulo de ventas no tiene `PrismaClient["saleLine"]` y el typecheck
 * falla. El generador conserva solo los `get` de los modelos del esquema compuesto; el resto del
 * archivo (contexto, transacciones, comprobación de arranque) se copia tal cual.
 */

const START = "// <modelos-de-la-composicion>";
const END = "// </modelos-de-la-composicion>";

function delegateOf(model: string): string {
  return `${model.charAt(0).toLowerCase()}${model.slice(1)}`;
}

export function transformPrismaService(source: string, models: readonly string[]): string {
  const start = source.indexOf(START);
  const end = source.indexOf(END);
  if (start === -1 || end === -1 || end < start) {
    throw new GenerationError([
      "prisma.service.ts no tiene los marcadores de modelos: no se puede adaptar a la composición.",
    ]);
  }
  const delegates = new Set(models.map(delegateOf));
  const body = source.slice(start + START.length, end);
  const blocks = body
    .split(/(?=^\s{2}get )/m)
    .map((block) => block.trim())
    .filter((block) => block.length > 0);
  const kept: string[] = [];
  for (const block of blocks) {
    if (block.startsWith("//")) {
      continue;
    }
    const name = /^get (\w+)\(\)/.exec(block)?.[1];
    if (!name) {
      throw new GenerationError([
        "prisma.service.ts tiene un bloque delimitado que no es un `get` de modelo.",
      ]);
    }
    if (delegates.has(name)) {
      kept.push(block.replace(/\n\s*$/, ""));
    }
  }
  if (kept.length === 0) {
    throw new GenerationError([
      "La composición no tiene modelos: prisma.service.ts quedaría sin delegados.",
    ]);
  }
  const rendered = kept.map((block) => `  ${block}`).join("\n\n");
  return `${source.slice(0, start)}${rendered}\n  ${source.slice(end)}`;
}

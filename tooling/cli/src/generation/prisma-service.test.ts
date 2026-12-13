import { describe, expect, it } from "vitest";
import { transformPrismaService } from "./prisma-service.js";

const source = `@Injectable()
export class PrismaService {
  // <modelos-de-la-composicion>
  get user(): PrismaClient["user"] {
    return this.delegate("user");
  }

  get product(): PrismaClient["product"] {
    return this.delegate("product");
  }

  get saleLine(): PrismaClient["saleLine"] {
    return this.delegate("saleLine");
  }
  // </modelos-de-la-composicion>
}
`;

describe("transformPrismaService", () => {
  it("conserva solo los delegados de los modelos de la composición", () => {
    const result = transformPrismaService(source, ["User", "Product"]);
    expect(result).toContain('get user(): PrismaClient["user"]');
    expect(result).toContain('get product(): PrismaClient["product"]');
    expect(result).not.toContain("saleLine");
    expect(result).not.toContain("<modelos-de-la-composicion>");
    expect(result.trimEnd().endsWith("}")).toBe(true);
  });

  it("falla si el archivo no tiene los marcadores", () => {
    expect(() => transformPrismaService("export class A {}", ["User"])).toThrow(/marcadores/);
  });

  it("falla si no queda ningún delegado", () => {
    expect(() => transformPrismaService(source, ["Coupon"])).toThrow(/sin delegados/);
  });
});

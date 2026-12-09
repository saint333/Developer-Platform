import { BadRequestException, ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { JwtAuthGuard } from "./jwt-auth.guard";

/** `handleRequest` no depende de Passport: se prueba sobre una instancia del guard. */
function handleRequest<T>(err: unknown, user: T | false): T {
  return new JwtAuthGuard().handleRequest<T>(err, user);
}

describe("JwtAuthGuard", () => {
  it("conserva el 403 de la estrategia cuando falta la membresía", () => {
    expect(() => handleRequest(new ForbiddenException("Sin acceso"), false)).toThrow(ForbiddenException);
  });

  it("conserva el 400 de la estrategia cuando falta la cabecera de organización", () => {
    expect(() => handleRequest(new BadRequestException("Cabecera obligatoria"), false)).toThrow(
      BadRequestException,
    );
  });

  it("responde 401 cuando no hay usuario ni error", () => {
    expect(() => handleRequest(undefined, false)).toThrow(UnauthorizedException);
  });

  it("devuelve el usuario autenticado", () => {
    const user = { id: "user-1" };
    expect(handleRequest(undefined, user)).toBe(user);
  });
});

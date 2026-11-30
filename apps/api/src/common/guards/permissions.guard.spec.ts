import type { ExecutionContext} from "@nestjs/common";
import { ForbiddenException } from "@nestjs/common";
import type { Reflector } from "@nestjs/core";
import { PERMISSIONS_KEY } from "../decorators/require-permissions.decorator";
import { PermissionsGuard } from "./permissions.guard";

function contextWith(user: { permissions: string[] } | undefined): ExecutionContext {
  return {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe("PermissionsGuard", () => {
  function guardRequiring(permissions: string[] | undefined): PermissionsGuard {
    const reflector = { getAllAndOverride: jest.fn().mockReturnValue(permissions) } as unknown as Reflector;
    return new PermissionsGuard(reflector);
  }

  it("permite el acceso cuando no se exige ningún permiso", () => {
    expect(guardRequiring(undefined).canActivate(contextWith({ permissions: [] }))).toBe(true);
  });

  it("permite el acceso cuando el usuario tiene todos los permisos", () => {
    const guard = guardRequiring(["users.read"]);
    expect(guard.canActivate(contextWith({ permissions: ["users.read", "roles.read"] }))).toBe(true);
  });

  it("rechaza con 403 cuando falta un permiso", () => {
    const guard = guardRequiring(["users.read", "roles.manage"]);
    expect(() => guard.canActivate(contextWith({ permissions: ["users.read"] }))).toThrow(ForbiddenException);
  });

  it("rechaza cuando no hay usuario autenticado", () => {
    expect(() => guardRequiring(["users.read"]).canActivate(contextWith(undefined))).toThrow(ForbiddenException);
  });

  it("lee los permisos del metadato PERMISSIONS_KEY", () => {
    const getAllAndOverride = jest.fn().mockReturnValue(undefined);
    new PermissionsGuard({ getAllAndOverride } as unknown as Reflector).canActivate(contextWith({ permissions: [] }));
    expect(getAllAndOverride).toHaveBeenCalledWith(PERMISSIONS_KEY, expect.any(Array));
  });
});

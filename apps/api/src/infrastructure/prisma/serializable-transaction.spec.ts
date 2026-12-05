import { ConflictException } from "@nestjs/common";
import { Prisma } from "./generated/client";
import type { PrismaService } from "./prisma.module";
import {
  isSerializationFailure,
  runSerializable,
  SERIALIZABLE_MAX_ATTEMPTS,
} from "./serializable-transaction";

function p2034(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError("write conflict", {
    code: "P2034",
    clientVersion: "test",
  });
}

function driverWriteConflict(): Error {
  const error = new Error("TransactionWriteConflict");
  error.name = "DriverAdapterError";
  Object.assign(error, { cause: { kind: "TransactionWriteConflict" } });
  return error;
}

function prismaWith(transaction: jest.Mock): PrismaService {
  return { $transaction: transaction } as unknown as PrismaService;
}

describe("isSerializationFailure", () => {
  it("reconoce P2034 y el conflicto de escritura del adaptador", () => {
    expect(isSerializationFailure(p2034())).toBe(true);
    expect(isSerializationFailure(driverWriteConflict())).toBe(true);
  });

  it("no confunde otros errores con un fallo de serialización", () => {
    expect(isSerializationFailure(new Error("boom"))).toBe(false);
    expect(isSerializationFailure(null)).toBe(false);
    expect(isSerializationFailure(new Error("x"))).toBe(false);
  });
});

describe("runSerializable", () => {
  it("devuelve el resultado sin reintentar cuando no hay conflicto", async () => {
    const transaction = jest.fn((fn: () => Promise<string>) => fn());
    await expect(runSerializable(prismaWith(transaction), () => Promise.resolve("ok"))).resolves.toBe("ok");
    expect(transaction).toHaveBeenCalledTimes(1);
  });

  it("reintenta ante P2034 y termina si el siguiente intento tiene éxito", async () => {
    const transaction = jest
      .fn()
      .mockRejectedValueOnce(p2034())
      .mockRejectedValueOnce(driverWriteConflict())
      .mockResolvedValueOnce("ok");
    await expect(runSerializable(prismaWith(transaction), () => Promise.resolve("ok"))).resolves.toBe("ok");
    expect(transaction).toHaveBeenCalledTimes(3);
  });

  it("se detiene tras el máximo de intentos y devuelve 409 controlado", async () => {
    const transaction = jest.fn().mockRejectedValue(p2034());
    await expect(runSerializable(prismaWith(transaction), () => Promise.resolve("ok"))).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(transaction).toHaveBeenCalledTimes(SERIALIZABLE_MAX_ATTEMPTS);
  });

  it("propaga sin reintentar los errores que no son de serialización", async () => {
    const boom = new Error("validación");
    const transaction = jest.fn().mockRejectedValue(boom);
    await expect(runSerializable(prismaWith(transaction), () => Promise.resolve("ok"))).rejects.toBe(boom);
    expect(transaction).toHaveBeenCalledTimes(1);
  });
});

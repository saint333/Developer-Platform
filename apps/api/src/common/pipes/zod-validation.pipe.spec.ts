import { BadRequestException } from "@nestjs/common";
import { z } from "zod";
import { ZodValidationPipe } from "./zod-validation.pipe";

describe("ZodValidationPipe", () => {
  const schema = z.object({ email: z.email(), password: z.string().min(8) });
  const pipe = new ZodValidationPipe(schema);

  it("devuelve el valor validado cuando el cuerpo es correcto", () => {
    expect(pipe.transform({ email: "a@b.co", password: "12345678" })).toEqual({
      email: "a@b.co",
      password: "12345678",
    });
  });

  it("responde 400 con un mensaje por campo cuando el cuerpo no es válido", () => {
    expect(() => pipe.transform({ email: "no-es-email", password: "x" })).toThrow(BadRequestException);
    try {
      pipe.transform({ email: "no-es-email", password: "x" });
    } catch (error) {
      expect((error as BadRequestException).getResponse()).toEqual(
        expect.objectContaining<{ message: unknown }>({ message: expect.arrayContaining([expect.stringMatching(/^email:/)]) }),
      );
    }
  });
});

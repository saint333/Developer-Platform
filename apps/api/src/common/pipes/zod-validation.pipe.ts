import { BadRequestException, Injectable, PipeTransform } from "@nestjs/common";
import { ZodType, z } from "zod";

/** Valida el cuerpo de la petición con un esquema Zod y devuelve un error 400 sin detalles internos. */
@Injectable()
export class ZodValidationPipe<T extends ZodType> implements PipeTransform {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.infer<T> {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw new BadRequestException(result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`));
    }
    return result.data;
  }
}

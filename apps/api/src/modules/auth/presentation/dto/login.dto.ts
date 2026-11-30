import { ApiProperty } from "@nestjs/swagger";
import { z } from "zod";

export const loginSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(8).max(128),
});

export type LoginInput = z.infer<typeof loginSchema>;

/** Documentación Swagger de la entrada de login. La validación real usa el esquema Zod. */
export class LoginDto {
  @ApiProperty({ example: "admin@example.com" })
  email!: string;

  @ApiProperty({ minLength: 8 })
  password!: string;
}

import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { z } from "zod";

const email = z.email().max(254);
const name = z.string().trim().min(2).max(120);

export const createUserSchema = z.object({
  email,
  name,
  password: z.string().min(8).max(128),
});
export type CreateUserInput = z.infer<typeof createUserSchema>;

export const updateUserSchema = z
  .object({
    email: email.optional(),
    name: name.optional(),
    password: z.string().min(8).max(128).optional(),
  })
  .refine(
    (value) => value.email !== undefined || value.name !== undefined || value.password !== undefined,
    { error: "Indica al menos un campo a modificar" },
  );
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

/** El perfil propio no permite cambiar la contraseña sin verificar la actual. */
export const updateProfileSchema = z
  .object({ email: email.optional(), name: name.optional() })
  .refine((value) => value.email !== undefined || value.name !== undefined, {
    error: "Indica al menos un campo a modificar",
  });
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const updateUserStatusSchema = z.object({ isActive: z.boolean() });
export type UpdateUserStatusInput = z.infer<typeof updateUserStatusSchema>;

export const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).optional(),
});
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;

export class CreateUserDto {
  @ApiProperty({ format: "email", example: "persona@example.com" })
  email!: string;

  @ApiProperty({ example: "Persona Ejemplo" })
  name!: string;

  @ApiProperty({ minLength: 8, maxLength: 128, example: "ContraseñaSegura123" })
  password!: string;
}

export class UpdateUserDto {
  @ApiPropertyOptional({ type: String, format: "email" })
  email?: string;

  @ApiPropertyOptional()
  name?: string;

  @ApiPropertyOptional({ minLength: 8, maxLength: 128, description: "Restablece la contraseña y revoca las sesiones" })
  password?: string;
}

export class UpdateProfileDto {
  @ApiPropertyOptional({ type: String, format: "email" })
  email?: string;

  @ApiPropertyOptional()
  name?: string;
}

export class UpdateUserStatusDto {
  @ApiProperty()
  isActive!: boolean;
}

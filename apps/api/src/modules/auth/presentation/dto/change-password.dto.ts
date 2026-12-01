import { ApiProperty } from "@nestjs/swagger";
import { z } from "zod";

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(8).max(128),
  })
  .refine((value) => value.currentPassword !== value.newPassword, {
    error: "La nueva contraseña debe ser diferente a la actual",
    path: ["newPassword"],
  });
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export class ChangePasswordDto {
  @ApiProperty({ example: "ContraseñaActual123" })
  currentPassword!: string;

  @ApiProperty({ minLength: 8, maxLength: 128, example: "ContraseñaNueva123" })
  newPassword!: string;
}

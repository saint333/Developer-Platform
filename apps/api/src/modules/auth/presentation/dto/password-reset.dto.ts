import { ApiProperty } from "@nestjs/swagger";
import { z } from "zod";

export const requestPasswordResetSchema = z.object({
  email: z.email().max(254),
});

export type RequestPasswordResetInput = z.infer<typeof requestPasswordResetSchema>;

export const confirmPasswordResetSchema = z.object({
  token: z.string().min(20).max(512),
  newPassword: z.string().min(8).max(128),
});

export type ConfirmPasswordResetInput = z.infer<typeof confirmPasswordResetSchema>;

/** Documentación Swagger de `POST /auth/forgot-password`. La validación real usa Zod. */
export class RequestPasswordResetDto {
  @ApiProperty({ example: "ana@example.com" })
  email!: string;
}

/** Documentación Swagger de `POST /auth/reset-password`. La validación real usa Zod. */
export class ConfirmPasswordResetDto {
  @ApiProperty({ description: "Token del enlace de recuperación", minLength: 20 })
  token!: string;

  @ApiProperty({ minLength: 8 })
  newPassword!: string;
}

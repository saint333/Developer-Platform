import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { z } from "zod";

export const createPermissionSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3)
    .max(100)
    .regex(/^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/, "Formato requerido: recurso.acción"),
  description: z.string().trim().max(255).optional(),
});
export type CreatePermissionInput = z.infer<typeof createPermissionSchema>;

export class CreatePermissionDto {
  @ApiProperty({ example: "inventory.read" })
  code!: string;

  @ApiPropertyOptional()
  description?: string;
}

export class PermissionResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty({ example: "users.read" }) code!: string;
  @ApiProperty({ nullable: true, type: String }) description!: string | null;
}

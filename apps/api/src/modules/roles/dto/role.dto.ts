import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { z } from "zod";

const roleName = z
  .string()
  .trim()
  .min(3)
  .max(50)
  .regex(/^[A-Za-z][A-Za-z0-9_]*$/, "Usa letras, números y guion bajo");

export const createRoleSchema = z.object({
  name: roleName,
  description: z.string().trim().max(255).optional(),
  permissionCodes: z.array(z.string().min(3).max(100)).max(100).default([]),
});
export type CreateRoleInput = z.infer<typeof createRoleSchema>;

export const updateRoleSchema = z
  .object({
    name: roleName.optional(),
    description: z.string().trim().max(255).optional(),
  })
  .refine((value) => value.name !== undefined || value.description !== undefined, {
    error: "Indica al menos un campo a modificar",
  });
export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;

export const setPermissionsSchema = z.object({
  permissionCodes: z.array(z.string().min(3).max(100)).max(100),
});
export type SetPermissionsInput = z.infer<typeof setPermissionsSchema>;

export class CreateRoleDto {
  @ApiProperty({ example: "MANAGER" })
  name!: string;

  @ApiPropertyOptional()
  description?: string;

  @ApiPropertyOptional({ type: [String], example: ["users.read"] })
  permissionCodes?: string[];
}

export class UpdateRoleDto {
  @ApiPropertyOptional({ example: "MANAGER" })
  name?: string;

  @ApiPropertyOptional()
  description?: string;
}

export class SetPermissionsDto {
  @ApiProperty({ type: [String], example: ["users.read", "roles.read"] })
  permissionCodes!: string[];
}

export class RoleResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ nullable: true, type: String }) description!: string | null;
  @ApiProperty({ type: [String] }) permissionCodes!: string[];
  @ApiProperty() userCount!: number;
  @ApiProperty({ description: "Rol de sistema inmutable, administrado solo por la plataforma" })
  isSystem!: boolean;
  @ApiProperty({ nullable: true, type: String, description: "Nulo en roles de sistema" })
  organizationId!: string | null;
  @ApiProperty({ format: "date-time" }) createdAt!: string;
}

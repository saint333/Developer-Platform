import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { z } from "zod";

const name = z.string().trim().min(2).max(120);
const slug = z
  .string()
  .trim()
  .toLowerCase()
  .min(2)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Usa solo minúsculas, números y guiones");
const status = z.enum(["ACTIVE", "SUSPENDED"]);

export const createOrganizationSchema = z.object({ name, slug: slug.optional() });
export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;

export const updateOrganizationSchema = z
  .object({ name: name.optional(), slug: slug.optional() })
  .refine((value) => value.name !== undefined || value.slug !== undefined, {
    error: "Indica al menos un campo a modificar",
  });
export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;

export const addOrganizationMemberSchema = z.object({ email: z.email().max(254) });
export type AddOrganizationMemberInput = z.infer<typeof addOrganizationMemberSchema>;

export const updateOrganizationMemberSchema = z.object({ status });
export type UpdateOrganizationMemberInput = z.infer<typeof updateOrganizationMemberSchema>;

export const updateOrganizationStatusSchema = z.object({ isActive: z.boolean() });
export type UpdateOrganizationStatusInput = z.infer<typeof updateOrganizationStatusSchema>;

export class CreateOrganizationDto {
  @ApiProperty({ example: "Sucursal Norte" })
  name!: string;

  @ApiPropertyOptional({ example: "sucursal-norte", description: "Se genera desde el nombre si se omite" })
  slug?: string;
}

export class UpdateOrganizationDto {
  @ApiPropertyOptional()
  name?: string;

  @ApiPropertyOptional()
  slug?: string;
}

export class AddOrganizationMemberDto {
  @ApiProperty({ format: "email", description: "Debe corresponder a un usuario ya registrado" })
  email!: string;
}

export class UpdateOrganizationMemberDto {
  @ApiProperty({ enum: ["ACTIVE", "SUSPENDED"] })
  status!: "ACTIVE" | "SUSPENDED";
}

export class UpdateOrganizationStatusDto {
  @ApiProperty()
  isActive!: boolean;
}

export class OrganizationResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() slug!: string;
  @ApiProperty() isActive!: boolean;
  @ApiProperty() memberCount!: number;
  @ApiProperty({ format: "date-time" }) createdAt!: string;
  @ApiProperty({ format: "date-time" }) updatedAt!: string;
}

export class OrganizationMemberResponseDto {
  @ApiProperty() userId!: string;
  @ApiProperty() email!: string;
  @ApiProperty() name!: string;
  @ApiProperty() userActive!: boolean;
  @ApiProperty({ enum: ["ACTIVE", "SUSPENDED"] }) status!: "ACTIVE" | "SUSPENDED";
  @ApiProperty({ type: [String], description: "Roles del usuario dentro de la organización" })
  roleNames!: string[];
  @ApiProperty({ format: "date-time" }) joinedAt!: string;
}

import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { z } from "zod";

const name = z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres").max(120);
const slug = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "El slug debe tener al menos 2 caracteres")
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Usa solo minúsculas, números y guiones");
const description = z.string().trim().max(500).nullable().optional();

export const createCategorySchema = z.object({
  name,
  slug: slug.optional(),
  description,
});
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;

export const updateCategorySchema = z
  .object({
    name: name.optional(),
    slug: slug.optional(),
    description: description,
  })
  .refine((value) => Object.keys(value).length > 0, {
    error: "Indica al menos un campo a modificar",
  });
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;

export const updateCategoryStatusSchema = z.object({ isActive: z.boolean() });
export type UpdateCategoryStatusInput = z.infer<typeof updateCategoryStatusSchema>;

export const listCategoriesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});
export type ListCategoriesQuery = z.infer<typeof listCategoriesQuerySchema>;

export class CreateCategoryDto {
  @ApiProperty({ example: "Ropa" })
  name!: string;

  @ApiPropertyOptional({ example: "ropa", description: "Se genera desde el nombre si se omite" })
  slug?: string;

  @ApiPropertyOptional({ type: String, example: "Prendas y accesorios", nullable: true })
  description?: string | null;
}

export class UpdateCategoryDto {
  @ApiPropertyOptional()
  name?: string;

  @ApiPropertyOptional()
  slug?: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  description?: string | null;
}

export class UpdateCategoryStatusDto {
  @ApiProperty()
  isActive!: boolean;
}

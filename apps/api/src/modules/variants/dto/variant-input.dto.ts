import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { z } from "zod";

const sku = z
  .string()
  .trim()
  .toUpperCase()
  .min(2, "El SKU debe tener al menos 2 caracteres")
  .max(64)
  .regex(/^[A-Z0-9._-]+$/, "Usa solo letras, números, punto, guion y guion bajo");
const name = z.string().trim().min(1, "El nombre es obligatorio").max(160);
const price = z.number().nonnegative().max(9_999_999_999.99);

export const createVariantSchema = z.object({
  productId: z.uuid(),
  sku,
  name,
  price: price.nullable().optional(),
});
export type CreateVariantInput = z.infer<typeof createVariantSchema>;

export const updateVariantSchema = z
  .object({
    sku: sku.optional(),
    name: name.optional(),
    price: price.nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    error: "Indica al menos un campo a modificar",
  });
export type UpdateVariantInput = z.infer<typeof updateVariantSchema>;

export const updateVariantStatusSchema = z.object({ isActive: z.boolean() });
export type UpdateVariantStatusInput = z.infer<typeof updateVariantStatusSchema>;

export const listVariantsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  productId: z.uuid().optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});
export type ListVariantsQuery = z.infer<typeof listVariantsQuerySchema>;

export class CreateVariantDto {
  @ApiProperty({ format: "uuid" })
  productId!: string;

  @ApiProperty({ example: "CAM-001-M-RJ" })
  sku!: string;

  @ApiProperty({ example: "Talla M, rojo" })
  name!: string;

  @ApiPropertyOptional({ type: Number, nullable: true, description: "Precio propio; si es null, se usa el del producto" })
  price?: number | null;
}

export class UpdateVariantDto {
  @ApiPropertyOptional()
  sku?: string;

  @ApiPropertyOptional()
  name?: string;

  @ApiPropertyOptional({ type: Number, nullable: true })
  price?: number | null;
}

export class UpdateVariantStatusDto {
  @ApiProperty()
  isActive!: boolean;
}

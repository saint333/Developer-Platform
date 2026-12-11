import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { z } from "zod";

const sku = z
  .string()
  .trim()
  .toUpperCase()
  .min(2, "El SKU debe tener al menos 2 caracteres")
  .max(64)
  .regex(/^[A-Z0-9._-]+$/, "Usa solo letras, números, punto, guion y guion bajo");
const name = z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres").max(160);
const description = z.string().trim().max(1000).nullable().optional();
const money = z.number().nonnegative().max(9_999_999_999.99);

export const createProductSchema = z.object({
  sku,
  name,
  description,
  price: money,
  cost: money.nullable().optional(),
  categoryId: z.uuid().nullable().optional(),
});
export type CreateProductInput = z.infer<typeof createProductSchema>;

export const updateProductSchema = z
  .object({
    sku: sku.optional(),
    name: name.optional(),
    description,
    price: money.optional(),
    cost: money.nullable().optional(),
    categoryId: z.uuid().nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    error: "Indica al menos un campo a modificar",
  });
export type UpdateProductInput = z.infer<typeof updateProductSchema>;

export const updateProductStatusSchema = z.object({ isActive: z.boolean() });
export type UpdateProductStatusInput = z.infer<typeof updateProductStatusSchema>;

export const listProductsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(160).optional(),
  categoryId: z.uuid().optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});
export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>;

export class CreateProductDto {
  @ApiProperty({ example: "CAM-001" })
  sku!: string;

  @ApiProperty({ example: "Camiseta básica" })
  name!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  description?: string | null;

  @ApiProperty({ example: 19.99, description: "Precio de venta" })
  price!: number;

  @ApiPropertyOptional({ type: Number, example: 8.5, nullable: true, description: "Coste interno" })
  cost?: number | null;

  @ApiPropertyOptional({ type: String, format: "uuid", nullable: true })
  categoryId?: string | null;
}

export class UpdateProductDto {
  @ApiPropertyOptional()
  sku?: string;

  @ApiPropertyOptional()
  name?: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  description?: string | null;

  @ApiPropertyOptional()
  price?: number;

  @ApiPropertyOptional({ type: Number, nullable: true })
  cost?: number | null;

  @ApiPropertyOptional({ type: String, format: "uuid", nullable: true })
  categoryId?: string | null;
}

export class UpdateProductStatusDto {
  @ApiProperty()
  isActive!: boolean;
}

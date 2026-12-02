import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { z } from "zod";

const code = z
  .string()
  .trim()
  .toUpperCase()
  .min(2, "El código debe tener al menos 2 caracteres")
  .max(32)
  .regex(/^[A-Z0-9]+(?:[-_][A-Z0-9]+)*$/, "Usa solo letras, números, guion y guion bajo");
const name = z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres").max(120);

export const createWarehouseSchema = z.object({ code, name });
export type CreateWarehouseInput = z.infer<typeof createWarehouseSchema>;

export const updateWarehouseSchema = z
  .object({ name: name.optional() })
  .refine((value) => Object.keys(value).length > 0, {
    error: "Indica al menos un campo a modificar",
  });
export type UpdateWarehouseInput = z.infer<typeof updateWarehouseSchema>;

export const updateWarehouseStatusSchema = z.object({ isActive: z.boolean() });
export type UpdateWarehouseStatusInput = z.infer<typeof updateWarehouseStatusSchema>;

export const listWarehousesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});
export type ListWarehousesQuery = z.infer<typeof listWarehousesQuerySchema>;

export class CreateWarehouseDto {
  @ApiProperty({ example: "CEN", description: "Código único en mayúsculas" })
  code!: string;

  @ApiProperty({ example: "Almacén central" })
  name!: string;
}

export class UpdateWarehouseDto {
  @ApiPropertyOptional({ example: "Almacén central norte" })
  name?: string;
}

export class UpdateWarehouseStatusDto {
  @ApiProperty()
  isActive!: boolean;
}

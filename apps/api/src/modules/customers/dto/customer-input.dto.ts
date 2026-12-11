import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { z } from "zod";

const code = z
  .string()
  .trim()
  .toUpperCase()
  .min(2, "El código debe tener al menos 2 caracteres")
  .max(32)
  .regex(/^[A-Z0-9._-]+$/, "Usa solo letras, números, punto, guion y guion bajo");
const name = z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres").max(160);
const taxId = z.string().trim().min(4, "El documento fiscal es demasiado corto").max(32).nullable().optional();
const email = z.email("El correo no es válido").max(160).nullable().optional();
const phone = z.string().trim().max(40).nullable().optional();
const address = z.string().trim().max(300).nullable().optional();

export const createCustomerSchema = z.object({
  code,
  name,
  taxId,
  email,
  phone,
  address,
});
export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;

export const updateCustomerSchema = z
  .object({
    code: code.optional(),
    name: name.optional(),
    taxId,
    email,
    phone,
    address,
  })
  .refine((value) => Object.keys(value).length > 0, {
    error: "Indica al menos un campo a modificar",
  });
export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;

export const updateCustomerStatusSchema = z.object({ isActive: z.boolean() });
export type UpdateCustomerStatusInput = z.infer<typeof updateCustomerStatusSchema>;

export const listCustomersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(160).optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});
export type ListCustomersQuery = z.infer<typeof listCustomersQuerySchema>;

export class CreateCustomerDto {
  @ApiProperty({ example: "CLI-001" })
  code!: string;

  @ApiProperty({ example: "María López" })
  name!: string;

  @ApiPropertyOptional({ type: String, nullable: true, example: "12345678Z" })
  taxId?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: "maria@example.com" })
  email?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: "+34 600 000 000" })
  phone?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  address?: string | null;
}

export class UpdateCustomerDto {
  @ApiPropertyOptional()
  code?: string;

  @ApiPropertyOptional()
  name?: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  taxId?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  email?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  phone?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  address?: string | null;
}

export class UpdateCustomerStatusDto {
  @ApiProperty()
  isActive!: boolean;
}

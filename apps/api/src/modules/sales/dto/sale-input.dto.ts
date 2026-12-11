import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { z } from "zod";

export const saleStatuses = ["DRAFT", "CONFIRMED", "CANCELLED"] as const;
export type SaleStatus = (typeof saleStatuses)[number];

const money = z.number().nonnegative().max(9_999_999_999.99);
const number = z
  .string()
  .trim()
  .toUpperCase()
  .min(3, "El número debe tener al menos 3 caracteres")
  .max(32)
  .regex(/^[A-Z0-9._-]+$/, "Usa solo letras, números, punto, guion y guion bajo");

const saleLine = z.object({
  productId: z.uuid(),
  quantity: z.number().int().min(1, "La cantidad debe ser mayor que cero").max(1_000_000),
  unitPrice: money,
});
export type SaleLineInput = z.infer<typeof saleLine>;

function noDuplicateProducts(lines: SaleLineInput[], ctx: z.RefinementCtx): void {
  const seen = new Set<string>();
  lines.forEach((line, index) => {
    if (seen.has(line.productId)) {
      ctx.addIssue({
        code: "custom",
        message: "Cada producto debe aparecer una sola vez en la venta",
        path: ["lines", index, "productId"],
      });
    }
    seen.add(line.productId);
  });
}

const lines = z.array(saleLine).min(1, "La venta necesita al menos una línea").max(200);
const notes = z.string().trim().max(500).nullable().optional();

export const createSaleSchema = z
  .object({
    number,
    customerId: z.uuid().nullable().optional(),
    warehouseId: z.uuid(),
    notes,
    lines,
  })
  .superRefine((value, ctx) => {
    noDuplicateProducts(value.lines, ctx);
  });
export type CreateSaleInput = z.infer<typeof createSaleSchema>;

export const updateSaleSchema = z
  .object({
    customerId: z.uuid().nullable().optional(),
    warehouseId: z.uuid().optional(),
    notes,
    lines: lines.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    error: "Indica al menos un campo a modificar",
  })
  .superRefine((value, ctx) => {
    if (value.lines) {
      noDuplicateProducts(value.lines, ctx);
    }
  });
export type UpdateSaleInput = z.infer<typeof updateSaleSchema>;

export const listSalesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(saleStatuses).optional(),
  customerId: z.uuid().optional(),
});
export type ListSalesQuery = z.infer<typeof listSalesQuerySchema>;

export const saleIdSchema = z.uuid();

export class SaleLineDto {
  @ApiProperty({ format: "uuid" }) productId!: string;
  @ApiProperty({ example: 2 }) quantity!: number;
  @ApiProperty({ example: 19.9, description: "Precio unitario de venta sin impuestos" })
  unitPrice!: number;
}

export class CreateSaleDto {
  @ApiProperty({ example: "VTA-0001" })
  number!: string;

  @ApiPropertyOptional({ type: String, format: "uuid", nullable: true, description: "Omitir en ventas de mostrador" })
  customerId?: string | null;

  @ApiProperty({ format: "uuid" })
  warehouseId!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  notes?: string | null;

  @ApiProperty({ type: [SaleLineDto] })
  lines!: SaleLineDto[];
}

export class UpdateSaleDto {
  @ApiPropertyOptional({ type: String, format: "uuid", nullable: true })
  customerId?: string | null;

  @ApiPropertyOptional({ type: String, format: "uuid" })
  warehouseId?: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  notes?: string | null;

  @ApiPropertyOptional({ type: [SaleLineDto] })
  lines?: SaleLineDto[];
}

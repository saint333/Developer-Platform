import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { z } from "zod";

export const purchaseStatuses = ["DRAFT", "RECEIVED", "CANCELLED"] as const;
export type PurchaseStatus = (typeof purchaseStatuses)[number];

const money = z.number().nonnegative().max(9_999_999_999.99);
const number = z
  .string()
  .trim()
  .toUpperCase()
  .min(3, "El número debe tener al menos 3 caracteres")
  .max(32)
  .regex(/^[A-Z0-9._-]+$/, "Usa solo letras, números, punto, guion y guion bajo");

const purchaseLine = z.object({
  productId: z.uuid(),
  quantity: z.number().int().min(1, "La cantidad debe ser mayor que cero").max(1_000_000),
  unitCost: money,
});
export type PurchaseLineInput = z.infer<typeof purchaseLine>;

function noDuplicateProducts(lines: PurchaseLineInput[], ctx: z.RefinementCtx): void {
  const seen = new Set<string>();
  lines.forEach((line, index) => {
    if (seen.has(line.productId)) {
      ctx.addIssue({
        code: "custom",
        message: "Cada producto debe aparecer una sola vez en la compra",
        path: ["lines", index, "productId"],
      });
    }
    seen.add(line.productId);
  });
}

const lines = z.array(purchaseLine).min(1, "La compra necesita al menos una línea").max(200);
const notes = z.string().trim().max(500).nullable().optional();

export const createPurchaseSchema = z
  .object({
    number,
    supplierId: z.uuid(),
    warehouseId: z.uuid(),
    notes,
    lines,
  })
  .superRefine((value, ctx) => {
    noDuplicateProducts(value.lines, ctx);
  });
export type CreatePurchaseInput = z.infer<typeof createPurchaseSchema>;

export const updatePurchaseSchema = z
  .object({
    supplierId: z.uuid().optional(),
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
export type UpdatePurchaseInput = z.infer<typeof updatePurchaseSchema>;

export const listPurchasesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(purchaseStatuses).optional(),
  supplierId: z.uuid().optional(),
});
export type ListPurchasesQuery = z.infer<typeof listPurchasesQuerySchema>;

export const purchaseIdSchema = z.uuid();

export class PurchaseLineDto {
  @ApiProperty({ format: "uuid" }) productId!: string;
  @ApiProperty({ example: 10 }) quantity!: number;
  @ApiProperty({ example: 9.5, description: "Coste unitario sin impuestos" }) unitCost!: number;
}

export class CreatePurchaseDto {
  @ApiProperty({ example: "CMP-0001" })
  number!: string;

  @ApiProperty({ format: "uuid" })
  supplierId!: string;

  @ApiProperty({ format: "uuid" })
  warehouseId!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  notes?: string | null;

  @ApiProperty({ type: [PurchaseLineDto] })
  lines!: PurchaseLineDto[];
}

export class UpdatePurchaseDto {
  @ApiPropertyOptional({ type: String, format: "uuid" })
  supplierId?: string;

  @ApiPropertyOptional({ type: String, format: "uuid" })
  warehouseId?: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  notes?: string | null;

  @ApiPropertyOptional({ type: [PurchaseLineDto] })
  lines?: PurchaseLineDto[];
}

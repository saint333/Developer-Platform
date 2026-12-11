import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { z } from "zod";

export const movementTypes = ["IN", "OUT", "ADJUSTMENT"] as const;
export type MovementType = (typeof movementTypes)[number];

export const createMovementSchema = z
  .object({
    productId: z.uuid(),
    warehouseId: z.uuid(),
    type: z.enum(movementTypes),
    // IN y OUT: cantidad positiva. ADJUSTMENT: delta con signo, distinto de cero.
    quantity: z.number().int().refine((value) => value !== 0, "La cantidad no puede ser cero"),
    reason: z.string().trim().max(240).nullable().optional(),
    idempotencyKey: z.string().trim().min(8, "La clave de idempotencia debe tener al menos 8 caracteres").max(128),
  })
  .superRefine((value, ctx) => {
    if (value.type !== "ADJUSTMENT" && value.quantity < 0) {
      ctx.addIssue({
        code: "custom",
        message: "IN y OUT requieren una cantidad positiva",
        path: ["quantity"],
      });
    }
  });
export type CreateMovementInput = z.infer<typeof createMovementSchema>;

export const listMovementsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  productId: z.uuid().optional(),
  warehouseId: z.uuid().optional(),
});
export type ListMovementsQuery = z.infer<typeof listMovementsQuerySchema>;

export const stockQuerySchema = z.object({
  productId: z.uuid().optional(),
  warehouseId: z.uuid().optional(),
});
export type StockQuery = z.infer<typeof stockQuerySchema>;

export class CreateMovementDto {
  @ApiProperty({ format: "uuid" }) productId!: string;
  @ApiProperty({ format: "uuid" }) warehouseId!: string;
  @ApiProperty({ enum: movementTypes }) type!: MovementType;
  @ApiProperty({ example: 10, description: "Entero. Positivo en IN y OUT; delta con signo en ADJUSTMENT" })
  quantity!: number;
  @ApiPropertyOptional({ type: String, nullable: true, example: "Compra proveedor X" }) reason?: string | null;
  @ApiProperty({ example: "mov-2026-12-01-0001", description: "Clave única para reintentos seguros" })
  idempotencyKey!: string;
}

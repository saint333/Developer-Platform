import { ApiPropertyOptional } from "@nestjs/swagger";
import { z } from "zod";

const dateOnly = /^\d{4}-\d{2}-\d{2}$/;

/** `from` con fecha sin hora empieza el día; `to` con fecha sin hora lo termina. */
const fromDate = z.preprocess(
  (value) =>
    typeof value === "string" && dateOnly.test(value) ? `${value}T00:00:00.000Z` : value,
  z.coerce.date(),
);
const toDate = z.preprocess(
  (value) =>
    typeof value === "string" && dateOnly.test(value) ? `${value}T23:59:59.999Z` : value,
  z.coerce.date(),
);

export const reportQuerySchema = z
  .object({
    from: fromDate.optional(),
    to: toDate.optional(),
  })
  .refine((value) => !value.from || !value.to || value.from <= value.to, {
    error: "El inicio del periodo no puede ser posterior al fin",
    path: ["from"],
  });
export type ReportQuery = z.infer<typeof reportQuerySchema>;

export class ReportQueryDto {
  @ApiPropertyOptional({ type: String, format: "date-time", description: "Inicio del periodo (por defecto, 30 días)" })
  from?: Date;

  @ApiPropertyOptional({ type: String, format: "date-time", description: "Fin del periodo (por defecto, ahora)" })
  to?: Date;
}

import { ApiProperty } from "@nestjs/swagger";

/** Contexto efectivo de la sesión: organización resuelta y permisos que el backend aplicará. */
export class SessionContextDto {
  @ApiProperty() userId!: string;
  @ApiProperty() organizationId!: string;
  @ApiProperty({ type: [String], example: ["products.read", "sales.create"] })
  permissions!: string[];
}

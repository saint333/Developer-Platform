import { ApiProperty } from "@nestjs/swagger";

export class MovementResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty({ format: "uuid" }) productId!: string;
  @ApiProperty({ format: "uuid" }) warehouseId!: string;
  @ApiProperty({ enum: ["IN", "OUT", "ADJUSTMENT"] }) type!: string;
  @ApiProperty() quantity!: number;
  @ApiProperty({ nullable: true, type: String }) reason!: string | null;
  @ApiProperty({ nullable: true, type: String }) actorId!: string | null;
  @ApiProperty({ format: "date-time" }) createdAt!: string;
}

export class PaginatedMovementsDto {
  @ApiProperty({ type: [MovementResponseDto] }) items!: MovementResponseDto[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
}

export class StockResponseDto {
  @ApiProperty({ format: "uuid" }) productId!: string;
  @ApiProperty({ format: "uuid" }) warehouseId!: string;
  @ApiProperty() quantity!: number;
}

import { ApiProperty } from "@nestjs/swagger";
import { purchaseStatuses, type PurchaseStatus } from "./purchase-input.dto";

export class PurchasePartyDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty() code!: string;
  @ApiProperty() name!: string;
}

export class PurchaseLineResponseDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty({ format: "uuid" }) productId!: string;
  @ApiProperty() sku!: string;
  @ApiProperty() name!: string;
  @ApiProperty() quantity!: number;
  @ApiProperty({ example: "9.50" }) unitCost!: string;
  @ApiProperty({ example: "95.00" }) lineTotal!: string;
}

export class PurchaseResponseDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty({ example: "CMP-0001" }) number!: string;
  @ApiProperty({ enum: purchaseStatuses }) status!: PurchaseStatus;
  @ApiProperty({ type: PurchasePartyDto }) supplier!: PurchasePartyDto;
  @ApiProperty({ type: PurchasePartyDto }) warehouse!: PurchasePartyDto;
  @ApiProperty({ type: String, nullable: true }) notes!: string | null;
  @ApiProperty({ type: [PurchaseLineResponseDto] }) lines!: PurchaseLineResponseDto[];
  @ApiProperty({ example: "95.00", description: "Suma de las líneas" }) total!: string;
  @ApiProperty({ type: String, format: "date-time", nullable: true }) receivedAt!: string | null;
  @ApiProperty({ format: "date-time" }) createdAt!: string;
  @ApiProperty({ format: "date-time" }) updatedAt!: string;
}

export class PaginatedPurchasesDto {
  @ApiProperty({ type: [PurchaseResponseDto] }) items!: PurchaseResponseDto[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
}

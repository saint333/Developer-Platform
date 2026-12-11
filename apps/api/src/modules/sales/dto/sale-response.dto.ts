import { ApiProperty } from "@nestjs/swagger";
import { saleStatuses, type SaleStatus } from "./sale-input.dto";

export class SaleWarehouseDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty() code!: string;
  @ApiProperty() name!: string;
}

export class SaleCustomerDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty() code!: string;
  @ApiProperty() name!: string;
}

export class SaleLineResponseDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty({ format: "uuid" }) productId!: string;
  @ApiProperty() sku!: string;
  @ApiProperty() name!: string;
  @ApiProperty() quantity!: number;
  @ApiProperty({ example: "19.90" }) unitPrice!: string;
  @ApiProperty({ example: "39.80" }) lineTotal!: string;
}

export class SaleResponseDto {
  @ApiProperty({ format: "uuid" }) id!: string;
  @ApiProperty({ example: "VTA-0001" }) number!: string;
  @ApiProperty({ enum: saleStatuses }) status!: SaleStatus;
  @ApiProperty({ type: SaleCustomerDto, nullable: true }) customer!: SaleCustomerDto | null;
  @ApiProperty({ type: SaleWarehouseDto }) warehouse!: SaleWarehouseDto;
  @ApiProperty({ type: String, nullable: true }) notes!: string | null;
  @ApiProperty({ type: [SaleLineResponseDto] }) lines!: SaleLineResponseDto[];
  @ApiProperty({ example: "39.80", description: "Suma de las líneas" }) total!: string;
  @ApiProperty({ type: String, format: "date-time", nullable: true }) confirmedAt!: string | null;
  @ApiProperty({ format: "date-time" }) createdAt!: string;
  @ApiProperty({ format: "date-time" }) updatedAt!: string;
}

export class PaginatedSalesDto {
  @ApiProperty({ type: [SaleResponseDto] }) items!: SaleResponseDto[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
}

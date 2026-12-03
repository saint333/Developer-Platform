import { ApiProperty } from "@nestjs/swagger";

export class ReportPeriodDto {
  @ApiProperty({ format: "date-time" }) from!: string;
  @ApiProperty({ format: "date-time" }) to!: string;
}

export class SalesSummaryDto {
  @ApiProperty({ description: "Ventas confirmadas en el periodo" }) count!: number;
  @ApiProperty() units!: number;
  @ApiProperty({ example: "1250.00" }) revenue!: string;
}

export class PurchasesSummaryDto {
  @ApiProperty({ description: "Compras recibidas en el periodo" }) count!: number;
  @ApiProperty() units!: number;
  @ApiProperty({ example: "840.00" }) cost!: string;
}

export class StockSummaryDto {
  @ApiProperty() totalUnits!: number;
  @ApiProperty() productCount!: number;
  @ApiProperty() warehouseCount!: number;
}

export class ReportOverviewDto {
  @ApiProperty({ type: ReportPeriodDto }) period!: ReportPeriodDto;
  @ApiProperty({ type: SalesSummaryDto }) sales!: SalesSummaryDto;
  @ApiProperty({ type: PurchasesSummaryDto }) purchases!: PurchasesSummaryDto;
  @ApiProperty({ type: StockSummaryDto }) stock!: StockSummaryDto;
}

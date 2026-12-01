import { ApiProperty } from "@nestjs/swagger";

export class ProductCategoryDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() slug!: string;
}

export class ProductResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() sku!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ nullable: true, type: String }) description!: string | null;
  @ApiProperty({ example: "19.99", description: "Decimal serializado como cadena" }) price!: string;
  @ApiProperty({ nullable: true, type: String, example: "8.50" }) cost!: string | null;
  @ApiProperty() isActive!: boolean;
  @ApiProperty({ type: ProductCategoryDto, nullable: true }) category!: ProductCategoryDto | null;
  @ApiProperty({ format: "date-time" }) createdAt!: string;
  @ApiProperty({ format: "date-time" }) updatedAt!: string;
}

export class PaginatedProductsDto {
  @ApiProperty({ type: [ProductResponseDto] }) items!: ProductResponseDto[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
}

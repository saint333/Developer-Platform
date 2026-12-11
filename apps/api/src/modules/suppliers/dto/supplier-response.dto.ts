import { ApiProperty } from "@nestjs/swagger";

export class SupplierResponseDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ example: "PROV-001" })
  code!: string;

  @ApiProperty({ example: "Suministros García S.L." })
  name!: string;

  @ApiProperty({ type: String, nullable: true, example: "B12345678" })
  taxId!: string | null;

  @ApiProperty({ type: String, nullable: true, example: "Javier García" })
  contactName!: string | null;

  @ApiProperty({ type: String, nullable: true, example: "ventas@example.com" })
  email!: string | null;

  @ApiProperty({ type: String, nullable: true })
  phone!: string | null;

  @ApiProperty({ type: String, nullable: true })
  address!: string | null;

  @ApiProperty()
  isActive!: boolean;

  @ApiProperty({ format: "date-time" })
  createdAt!: string;

  @ApiProperty({ format: "date-time" })
  updatedAt!: string;
}

export class PaginatedSuppliersDto {
  @ApiProperty({ type: [SupplierResponseDto] })
  items!: SupplierResponseDto[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;
}

import { ApiProperty } from "@nestjs/swagger";

export class CustomerResponseDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ example: "CLI-001" })
  code!: string;

  @ApiProperty({ example: "María López" })
  name!: string;

  @ApiProperty({ type: String, nullable: true, example: "12345678Z" })
  taxId!: string | null;

  @ApiProperty({ type: String, nullable: true, example: "maria@example.com" })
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

export class PaginatedCustomersDto {
  @ApiProperty({ type: [CustomerResponseDto] })
  items!: CustomerResponseDto[];

  @ApiProperty()
  total!: number;

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;
}

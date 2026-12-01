import { ApiProperty } from "@nestjs/swagger";

export class NotificationResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty() body!: string;
  @ApiProperty({ nullable: true, type: String, format: "date-time" }) readAt!: string | null;
  @ApiProperty({ format: "date-time" }) createdAt!: string;
}

export class UnreadCountDto {
  @ApiProperty() count!: number;
}

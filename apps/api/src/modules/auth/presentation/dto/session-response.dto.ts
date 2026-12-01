import { ApiProperty } from "@nestjs/swagger";

export class SessionResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty({ format: "date-time" }) createdAt!: string;
  @ApiProperty({ format: "date-time" }) expiresAt!: string;
  @ApiProperty({ nullable: true, type: String }) userAgent!: string | null;
  @ApiProperty({ nullable: true, type: String }) ipAddress!: string | null;
  @ApiProperty({ description: "Sesión usada por el access token actual" }) current!: boolean;
}

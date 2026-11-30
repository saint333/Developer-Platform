import { ApiProperty } from "@nestjs/swagger";

export class TokenResponseDto {
  @ApiProperty({ description: "Access token JWT de corta duración (Bearer)." })
  accessToken!: string;

  @ApiProperty({ description: "Segundos de validez del access token." })
  expiresIn!: number;
}

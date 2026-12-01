import { ApiProperty } from "@nestjs/swagger";
import { z } from "zod";

export const listFilesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type ListFilesQuery = z.infer<typeof listFilesQuerySchema>;

export class FileResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() originalName!: string;
  @ApiProperty() mimeType!: string;
  @ApiProperty() sizeBytes!: number;
  @ApiProperty({ nullable: true, type: String }) ownerId!: string | null;
  @ApiProperty({ format: "date-time" }) createdAt!: string;
}

export class PaginatedFilesDto {
  @ApiProperty({ type: [FileResponseDto] }) items!: FileResponseDto[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
}

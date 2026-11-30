import { Controller, Get, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiForbiddenResponse, ApiOkResponse, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { PermissionsGuard } from "../../common/guards/permissions.guard";
import { RequirePermissions } from "../../common/decorators/require-permissions.decorator";
import { PrismaService } from "../../infrastructure/prisma/prisma.module";
import { UserResponseDto } from "./dto/user-response.dto";
import { AuthenticatedUser } from "../auth/infrastructure/jwt.strategy";
import { CurrentUser } from "../../common/decorators/current-user.decorator";

@ApiTags("users")
@ApiBearerAuth()
@Controller("users")
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class UsersController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("me")
  @ApiOkResponse({ type: UserResponseDto })
  @ApiUnauthorizedResponse({ description: "Token ausente o no válido" })
  async me(@CurrentUser() user: AuthenticatedUser): Promise<UserResponseDto> {
    const row = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    return toDto(row);
  }

  @Get()
  @RequirePermissions("users.read")
  @ApiOkResponse({ type: [UserResponseDto] })
  @ApiForbiddenResponse({ description: "Falta el permiso users.read" })
  async list(): Promise<UserResponseDto[]> {
    const rows = await this.prisma.user.findMany({ orderBy: { createdAt: "asc" }, take: 100 });
    return rows.map(toDto);
  }
}

function toDto(row: { id: string; email: string; name: string; isActive: boolean; createdAt: Date }): UserResponseDto {
  return Object.assign(new UserResponseDto(), { id: row.id, email: row.email, name: row.name, isActive: row.isActive, createdAt: row.createdAt.toISOString() });
}

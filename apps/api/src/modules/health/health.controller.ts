import { Controller, Get, HttpCode, ServiceUnavailableException } from "@nestjs/common";
import { ApiOkResponse, ApiServiceUnavailableResponse, ApiTags } from "@nestjs/swagger";
import { PrismaService } from "../../infrastructure/prisma/prisma.module";

@ApiTags("health")
@Controller("health")
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  /** Liveness: el proceso responde. No comprueba dependencias. */
  @Get()
  @ApiOkResponse({ description: "El proceso está vivo" })
  check(): { status: "ok" } {
    return { status: "ok" };
  }

  /** Readiness: la base de datos responde. Devuelve 503 si no. */
  @Get("ready")
  @HttpCode(200)
  @ApiOkResponse({ description: "Listo para recibir tráfico" })
  @ApiServiceUnavailableResponse({ description: "La base de datos no responde" })
  async ready(): Promise<{ status: "ok"; database: "up" }> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: "ok", database: "up" };
    } catch {
      throw new ServiceUnavailableException({ status: "error", database: "down" });
    }
  }
}

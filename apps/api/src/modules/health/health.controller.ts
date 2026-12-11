import { Controller, Get, Header, HttpCode, ServiceUnavailableException } from "@nestjs/common";
import { ApiOkResponse, ApiProduces, ApiServiceUnavailableResponse, ApiTags } from "@nestjs/swagger";
import { metrics } from "../../common/metrics/metrics";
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

  /** Métricas RED en formato Prometheus. Solo agregados: sin usuarios, IDs ni secretos. */
  @Get("metrics")
  @Header("Content-Type", "text/plain; version=0.0.4; charset=utf-8")
  @ApiProduces("text/plain")
  @ApiOkResponse({ description: "Métricas RED de la instancia" })
  metrics(): string {
    return metrics.render();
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

import { Controller, Get } from "@nestjs/common";

@Controller("health")
export class HealthController {
  /** Liveness: el proceso responde. No comprueba dependencias. */
  @Get()
  check(): { status: "ok" } {
    return { status: "ok" };
  }
}

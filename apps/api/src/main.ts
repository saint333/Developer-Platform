import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { SwaggerModule } from "@nestjs/swagger";
import cookieParser from "cookie-parser";
import { randomUUID } from "node:crypto";
import type { Express, NextFunction, Request, Response } from "express";
import helmet from "helmet";
import { Logger } from "nestjs-pino";
import { AppModule } from "./app.module";
import { loadEnv } from "./config/env";
import { HttpExceptionFilter } from "./common/filters/http-exception.filter";
import { metricsMiddleware } from "./common/metrics/metrics";
import { createOpenApiDocument } from "./openapi/document";

async function bootstrap(): Promise<void> {
  const env = loadEnv();
  const app = await NestFactory.create(AppModule);
  app.useLogger(app.get(Logger));
  app.useGlobalFilters(new HttpExceptionFilter());
  app.use(
    helmet({
      // En desarrollo se desactiva para no romper Swagger UI; en producción la API solo
      // devuelve JSON y aplica una CSP restrictiva.
      contentSecurityPolicy: env.NODE_ENV === "production" ? undefined : false,
      hsts:
        env.NODE_ENV === "production"
          ? { maxAge: 15_552_000, includeSubDomains: true, preload: false }
          : false,
      crossOriginResourcePolicy: { policy: "cross-origin" },
      referrerPolicy: { policy: "no-referrer" },
    }),
  );
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    // El identificador se genera antes de pino para devolverlo también en las respuestas de error.
    const incoming = req.headers["x-request-id"];
    const requestId =
      typeof incoming === "string" && /^[A-Za-z0-9._-]{1,128}$/.test(incoming)
        ? incoming
        : randomUUID();
    (req as Request & { id?: string }).id = requestId;
    res.setHeader("X-Request-Id", requestId);
    next();
  });
  // Métricas RED por patrón de ruta (sin usuarios ni IDs) para /health/metrics.
  app.use(metricsMiddleware);
  app.use(cookieParser());
  // Sin proxy explícito, Express no confía en X-Forwarded-For y el rate limit usa la IP real.
  (app.getHttpAdapter().getInstance() as Express).set("trust proxy", env.TRUST_PROXY);
  app.enableCors({ origin: env.API_CORS_ORIGIN, credentials: true });

  if (env.NODE_ENV !== "production") {
    SwaggerModule.setup("docs", app, createOpenApiDocument(app));
  }

  await app.listen(env.API_PORT);
}

bootstrap().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

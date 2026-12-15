import { Test } from "@nestjs/testing";
import { UnauthorizedException, type INestApplication } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import cookieParser from "cookie-parser";
import { AuthController } from "./auth.controller";
import { AuthService } from "../application/auth.service";
import { SessionService } from "../application/session.service";
import { PasswordResetService } from "../application/password-reset.service";
import { loadEnv } from "../../../config/env";

const LIMIT = loadEnv().LOGIN_THROTTLE_LIMIT;

describe("AuthController POST /auth/login (límite de intentos)", () => {
  let app: INestApplication;
  const auth = { login: jest.fn().mockRejectedValue(new UnauthorizedException()) };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ThrottlerModule.forRoot([{ name: "default", ttl: 60_000, limit: 1000 }]),
      ],
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: SessionService, useValue: { listActive: jest.fn().mockResolvedValue([]) } },
        {
          provide: PasswordResetService,
          useValue: { request: jest.fn(), confirm: jest.fn() },
        },
        { provide: APP_GUARD, useClass: ThrottlerGuard },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    await app.listen(0);
  });

  afterAll(async () => {
    await app.close();
  });

  it("responde 401 hasta alcanzar el límite y 429 después", async () => {
    const body = { email: "admin@example.com", password: "wrong-password-x" };
    const statuses: number[] = [];
    const url = `${await app.getUrl()}/auth/login`;
    for (let i = 0; i < LIMIT + 2; i++) {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      statuses.push(res.status);
    }
    expect(statuses).toEqual([...Array<number>(LIMIT).fill(401), 429, 429]);
  });
});

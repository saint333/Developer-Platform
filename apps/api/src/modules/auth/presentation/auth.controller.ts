import { Body, Controller, HttpCode, HttpStatus, Post, Req, Res, UnauthorizedException, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiOkResponse, ApiTags, ApiUnauthorizedResponse } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Request, Response } from "express";
import { randomBytes } from "node:crypto";
import { loadEnv } from "../../../config/env";
import { AuthService } from "../application/auth.service";
import { CSRF_COOKIE, CsrfGuard } from "../infrastructure/csrf.guard";
import { TokenResponseDto } from "./dto/token-response.dto";
import { LoginInput, loginSchema } from "./dto/login.dto";
import { ZodValidationPipe } from "../../../common/pipes/zod-validation.pipe";

export const REFRESH_COOKIE = "refresh_token";

@ApiTags("auth")
@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post("login")
  @HttpCode(HttpStatus.OK)
  @Throttle({ login: { limit: loadEnv().LOGIN_THROTTLE_LIMIT, ttl: 15 * 60 * 1000 } })
  @ApiOkResponse({ type: TokenResponseDto })
  @ApiUnauthorizedResponse({ description: "Credenciales no válidas" })
  async login(@Body(new ZodValidationPipe(loginSchema)) body: LoginInput, @Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<TokenResponseDto> {
    const tokens = await this.auth.login(body.email, body.password, meta(req));
    this.setCookies(res, tokens.refreshToken);
    return Object.assign(new TokenResponseDto(), { accessToken: tokens.accessToken, expiresIn: loadEnv().JWT_ACCESS_TTL_SECONDS });
  }

  @Post("refresh")
  @HttpCode(HttpStatus.OK)
  @UseGuards(CsrfGuard)
  @ApiCookieAuth(REFRESH_COOKIE)
  @ApiOkResponse({ type: TokenResponseDto })
  @ApiUnauthorizedResponse({ description: "Refresh token no válido o revocado" })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<TokenResponseDto> {
    const token = req.cookies[REFRESH_COOKIE] as string | undefined;
    if (!token) {
      res.clearCookie(REFRESH_COOKIE);
      throw new UnauthorizedException();
    }
    const tokens = await this.auth.refresh(token, meta(req));
    this.setCookies(res, tokens.refreshToken);
    return Object.assign(new TokenResponseDto(), { accessToken: tokens.accessToken, expiresIn: loadEnv().JWT_ACCESS_TTL_SECONDS });
  }

  @Post("logout")
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(CsrfGuard)
  @ApiCookieAuth(REFRESH_COOKIE)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const token = req.cookies[REFRESH_COOKIE] as string | undefined;
    if (token) {
      await this.auth.logout(token);
    }
    res.clearCookie(REFRESH_COOKIE, { path: "/auth" });
    res.clearCookie(CSRF_COOKIE, { path: "/" });
  }

  private setCookies(res: Response, refreshToken: string): void {
    const secure = loadEnv().COOKIE_SECURE;
    res.cookie(REFRESH_COOKIE, refreshToken, {
      httpOnly: true,
      secure,
      sameSite: "strict",
      path: "/auth",
      maxAge: loadEnv().REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000,
    });
    // Cookie legible por JS solo para el patrón double submit; no es un token de sesión.
    res.cookie(CSRF_COOKIE, randomBytes(24).toString("base64url"), {
      httpOnly: false,
      secure,
      sameSite: "strict",
      path: "/",
    });
  }
}

function meta(req: Request): { userAgent?: string; ipAddress?: string } {
  return { userAgent: req.headers["user-agent"], ipAddress: req.ip };
}

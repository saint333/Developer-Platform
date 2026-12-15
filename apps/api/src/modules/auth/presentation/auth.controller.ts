import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiCookieAuth,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Request, Response } from "express";
import { randomBytes } from "node:crypto";
import { loadEnv } from "../../../config/env";
import { AuthService } from "../application/auth.service";
import { PasswordResetService } from "../application/password-reset.service";
import { SessionService } from "../application/session.service";
import { CSRF_COOKIE, CsrfGuard } from "../infrastructure/csrf.guard";
import { JwtAuthGuard } from "../../../common/guards/jwt-auth.guard";
import { CurrentUser } from "../../../common/decorators/current-user.decorator";
import type { AuthenticatedUser } from "../infrastructure/jwt.strategy";
import { TokenResponseDto } from "./dto/token-response.dto";
import { LoginDto, LoginInput, loginSchema } from "./dto/login.dto";
import { changePasswordSchema, type ChangePasswordInput } from "./dto/change-password.dto";
import {
  ConfirmPasswordResetDto,
  confirmPasswordResetSchema,
  RequestPasswordResetDto,
  requestPasswordResetSchema,
  type ConfirmPasswordResetInput,
  type RequestPasswordResetInput,
} from "./dto/password-reset.dto";
import { SessionResponseDto } from "./dto/session-response.dto";
import { SessionContextDto } from "./dto/session-context.dto";
import { ZodValidationPipe } from "../../../common/pipes/zod-validation.pipe";

export const REFRESH_COOKIE = "refresh_token";

@ApiTags("auth")
@Controller("auth")
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
    private readonly passwordReset: PasswordResetService,
  ) {}

  @Post("login")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: loadEnv().LOGIN_THROTTLE_LIMIT, ttl: 15 * 60 * 1000 } })
  @ApiBody({ type: LoginDto })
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

  @Get("session")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOkResponse({ type: SessionContextDto })
  @ApiUnauthorizedResponse({ description: "Token ausente o no válido" })
  session(@CurrentUser() user: AuthenticatedUser): SessionContextDto {
    return Object.assign(new SessionContextDto(), {
      userId: user.id,
      organizationId: user.organizationId,
      permissions: user.permissions,
    });
  }

  @Get("sessions")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOkResponse({ type: [SessionResponseDto] })
  @ApiUnauthorizedResponse({ description: "Token ausente o no válido" })
  async listSessions(@CurrentUser() user: AuthenticatedUser): Promise<SessionResponseDto[]> {
    const rows = await this.sessions.listActive(user.id);
    return rows.map((row) =>
      Object.assign(new SessionResponseDto(), {
        id: row.id,
        createdAt: row.createdAt.toISOString(),
        expiresAt: row.expiresAt.toISOString(),
        userAgent: row.userAgent,
        ipAddress: row.ipAddress,
        current: row.id === user.sessionId,
      }),
    );
  }

  @Delete("sessions/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiNoContentResponse({ description: "Sesión revocada" })
  @ApiNotFoundResponse({ description: "Sesión no encontrada" })
  async revokeSession(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string): Promise<void> {
    const revoked = await this.auth.revokeSession(user.id, id);
    if (!revoked) {
      throw new NotFoundException("Sesión no encontrada");
    }
  }

  @Post("change-password")
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiNoContentResponse({ description: "Contraseña actualizada; las demás sesiones se revocaron" })
  @ApiUnauthorizedResponse({ description: "Contraseña actual no válida" })
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(changePasswordSchema)) body: ChangePasswordInput,
  ): Promise<void> {
    await this.auth.changePassword(user.id, user.sessionId, body.currentPassword, body.newPassword);
  }

  /**
   * Solicita el enlace de recuperación. Responde 204 siempre, exista o no la cuenta, para no
   * permitir enumerar usuarios. Limitado por IP además del límite global de login.
   */
  @Post("forgot-password")
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: loadEnv().LOGIN_THROTTLE_LIMIT, ttl: 15 * 60 * 1000 } })
  @ApiBody({ type: RequestPasswordResetDto })
  @ApiNoContentResponse({ description: "Solicitud aceptada; si la cuenta existe se envía el correo" })
  async forgotPassword(
    @Body(new ZodValidationPipe(requestPasswordResetSchema)) body: RequestPasswordResetInput,
  ): Promise<void> {
    await this.passwordReset.request(body.email);
  }

  @Post("reset-password")
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: loadEnv().LOGIN_THROTTLE_LIMIT, ttl: 15 * 60 * 1000 } })
  @ApiBody({ type: ConfirmPasswordResetDto })
  @ApiNoContentResponse({ description: "Contraseña actualizada; las sesiones se revocaron" })
  @ApiBadRequestResponse({ description: "Enlace no válido, ya usado o caducado" })
  async resetPassword(
    @Body(new ZodValidationPipe(confirmPasswordResetSchema)) body: ConfirmPasswordResetInput,
  ): Promise<void> {
    await this.passwordReset.confirm(body.token, body.newPassword);
  }

  private setCookies(res: Response, refreshToken: string): void {    const secure = loadEnv().COOKIE_SECURE;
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

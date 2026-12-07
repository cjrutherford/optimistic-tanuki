import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClientProxy } from '@nestjs/microservices';
import { Throttle } from '@nestjs/throttler';
import { AuthCommands, ServiceTokens } from '@optimistic-tanuki/constants';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';
import { firstValueFrom } from 'rxjs';
import { errorPage, loginPage, mfaPage } from './oauth-server-pages';
import { OAuthServerSigner } from './oauth-server-signer';

const BASE = '/api/oauth';
const SESSION_COOKIE = 'ot_oauth_sid';
const CSRF_COOKIE = 'ot_oauth_csrf';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const CSRF_TTL_MS = 30 * 60 * 1000;
const MFA_TICKET_TTL_MS = 5 * 60 * 1000;
const AUTHORIZE_KEYS = [
  'response_type',
  'client_id',
  'redirect_uri',
  'code_challenge',
  'code_challenge_method',
  'state',
] as const;
type AuthorizeKey = (typeof AUTHORIZE_KEYS)[number];
type AuthorizeParams = Partial<Record<AuthorizeKey, string>>;

const limit = (envKey: string, fallback: number): number => {
  const parsed = Number(process.env[envKey]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};
const TTL = limit('THROTTLE_AUTH_TTL', 60000);
// Keyed to the gateway's `long` throttler, like the other credential routes.
const LOGIN_THROTTLE = {
  long: { limit: limit('THROTTLE_LOGIN_LIMIT', 10), ttl: TTL },
};
const TOKEN_THROTTLE = {
  long: { limit: limit('THROTTLE_OAUTH_TOKEN_LIMIT', 60), ttl: TTL },
};

const PAGE_CSP =
  "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'";

const pick = (source: unknown): AuthorizeParams => {
  const out: AuthorizeParams = {};
  if (!source || typeof source !== 'object') return out;
  for (const key of AUTHORIZE_KEYS) {
    const value = (source as Record<string, unknown>)[key];
    if (typeof value === 'string' && value.length <= 2048) out[key] = value;
  }
  return out;
};

const query = (params: AuthorizeParams): string =>
  new URLSearchParams(params as Record<string, string>).toString();

const redirectTarget = (
  redirectUri: string,
  extra: Record<string, string | undefined>
): string => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(extra)) {
    if (value !== undefined) search.set(key, value);
  }
  return `${redirectUri}${redirectUri.includes('?') ? '&' : '?'}${search}`;
};

const errorText = (error: unknown): string => {
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message);
  }
  return '';
};

const equal = (a: unknown, b: unknown): boolean => {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};

/**
 * Hosted OAuth 2 authorization-code + PKCE endpoints for the `statocyst`
 * client. Lives next to (and does not touch) the social-login `OAuthController`.
 * The existing OT web login keeps its tokens in browser storage and cannot
 * return to an arbitrary authorize URL, so sign-in is a small server-rendered
 * page here (password, then TOTP when enabled).
 */
@Controller('oauth')
export class OAuthServerController {
  private readonly signer: OAuthServerSigner;

  constructor(
    @Inject(ServiceTokens.AUTHENTICATION_SERVICE)
    private readonly authClient: ClientProxy,
    config: ConfigService
  ) {
    const secret =
      config.get<string>('auth.jwtSecret') ??
      config.get<string>('auth.jwt_secret') ??
      process.env['JWT_SECRET'] ??
      '';
    this.signer = new OAuthServerSigner(secret);
  }

  private rpc<T>(cmd: string, payload: unknown): Promise<T> {
    return firstValueFrom(this.authClient.send<T>({ cmd }, payload));
  }

  private secure(req: Request): boolean {
    return (
      process.env['NODE_ENV'] === 'production' ||
      req.secure ||
      !!req.get('x-forwarded-proto')?.includes('https')
    );
  }

  private page(res: Response, status: number, html: string): void {
    res
      .status(status)
      .set({
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': PAGE_CSP,
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      })
      .send(html);
  }

  private redirect(res: Response, status: 302 | 303, location: string): void {
    res
      .status(status)
      .set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
      .location(location)
      .send();
  }

  private cookieOptions(req: Request, maxAge: number) {
    return {
      httpOnly: true,
      sameSite: 'lax' as const,
      secure: this.secure(req),
      path: BASE,
      maxAge,
    };
  }

  private async validate(params: AuthorizeParams) {
    return this.rpc<{
      valid: boolean;
      reason?: string;
      clientError?: boolean;
      redirectError?: string;
    }>(AuthCommands.OAuthServerValidateAuthorize, params);
  }

  /** Answers a failed validation: a 400 page for client errors, never a redirect. */
  private rejectAuthorize(
    res: Response,
    params: AuthorizeParams,
    check: { clientError?: boolean; reason?: string; redirectError?: string }
  ): void {
    if (check.clientError || !params.redirect_uri) {
      this.page(
        res,
        400,
        errorPage(check.reason ?? 'This sign-in request is not valid.')
      );
      return;
    }
    this.redirect(
      res,
      302,
      redirectTarget(params.redirect_uri, {
        error: check.redirectError ?? 'invalid_request',
        state: params.state,
      })
    );
  }

  @Get('authorize')
  async authorize(
    @Query() rawQuery: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response
  ): Promise<void> {
    const params = pick(rawQuery);
    const check = await this.validate(params);
    if (!check.valid) return this.rejectAuthorize(res, params, check);

    const userId = this.signer.verify('session', req.cookies?.[SESSION_COOKIE]);
    if (userId) {
      try {
        const { code } = await this.rpc<{ code: string }>(
          AuthCommands.OAuthServerIssueCode,
          {
            userId,
            clientId: params.client_id,
            redirectUri: params.redirect_uri,
            codeChallenge: params.code_challenge,
          }
        );
        return this.redirect(
          res,
          302,
          redirectTarget(params.redirect_uri as string, {
            code,
            state: params.state,
          })
        );
      } catch {
        // Stale session (for example a deleted account): fall through to login.
        res.clearCookie(SESSION_COOKIE, { path: BASE });
      }
    }
    this.redirect(res, 302, `${BASE}/login?${query(params)}`);
  }

  @Get('login')
  async loginForm(
    @Query() rawQuery: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response
  ): Promise<void> {
    const params = pick(rawQuery);
    const check = await this.validate(params);
    if (!check.valid) return this.rejectAuthorize(res, params, check);
    const csrf = randomBytes(24).toString('base64url');
    res.cookie(CSRF_COOKIE, csrf, this.cookieOptions(req, CSRF_TTL_MS));
    this.page(
      res,
      200,
      loginPage({ action: `${BASE}/login?${query(params)}`, csrf })
    );
  }

  @Post('login')
  @Throttle(LOGIN_THROTTLE)
  async loginSubmit(
    @Query() rawQuery: Record<string, unknown>,
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response
  ): Promise<void> {
    const params = pick(rawQuery);
    const check = await this.validate(params);
    if (!check.valid) return this.rejectAuthorize(res, params, check);

    const action = `${BASE}/login?${query(params)}`;
    if (!equal(req.cookies?.[CSRF_COOKIE], body?.['csrf'])) {
      return this.page(
        res,
        403,
        errorPage('Your sign-in form expired. Go back and try again.')
      );
    }
    // The form token is single-purpose per page load; mint a fresh one for any re-render.
    const csrf = randomBytes(24).toString('base64url');
    const rerender = (html: (csrf: string) => string, status = 200) => {
      res.cookie(CSRF_COOKIE, csrf, this.cookieOptions(req, CSRF_TTL_MS));
      this.page(res, status, html(csrf));
    };
    const complete = (userId: string) => {
      res.cookie(
        SESSION_COOKIE,
        this.signer.sign('session', userId, SESSION_TTL_MS),
        this.cookieOptions(req, SESSION_TTL_MS)
      );
      res.clearCookie(CSRF_COOKIE, { path: BASE });
      // authorize issues the code and redirects to the client's redirect_uri.
      this.redirect(res, 303, `${BASE}/authorize?${query(params)}`);
    };

    if (body?.['step'] === 'mfa') {
      const userId = this.signer.verify('mfa-ticket', body['ticket']);
      if (!userId) {
        return rerender(
          (c) =>
            loginPage({
              action,
              csrf: c,
              error: 'That sign-in attempt expired. Please start again.',
            }),
          401
        );
      }
      try {
        await this.rpc(AuthCommands.OAuthServerMfaStep, {
          userId,
          token: typeof body['code'] === 'string' ? body['code'] : '',
        });
        return complete(userId);
      } catch (error) {
        const locked = errorText(error).includes('ACCOUNT_LOCKED');
        return rerender(
          (c) =>
            mfaPage({
              action,
              csrf: c,
              ticket: this.signer.sign('mfa-ticket', userId, MFA_TICKET_TTL_MS),
              error: locked
                ? 'Too many failed attempts. Try again later.'
                : 'That code was not valid.',
            }),
          401
        );
      }
    }

    const email = typeof body?.['email'] === 'string' ? body['email'] : '';
    const password =
      typeof body?.['password'] === 'string' ? body['password'] : '';
    try {
      if (!email || !password) throw new Error('missing');
      const result = await this.rpc<{ userId: string; mfaRequired: boolean }>(
        AuthCommands.OAuthServerPasswordStep,
        { email, password }
      );
      if (result.mfaRequired) {
        return rerender((c) =>
          mfaPage({
            action,
            csrf: c,
            ticket: this.signer.sign(
              'mfa-ticket',
              result.userId,
              MFA_TICKET_TTL_MS
            ),
          })
        );
      }
      return complete(result.userId);
    } catch (error) {
      const message = errorText(error);
      const friendly = message.includes('ACCOUNT_LOCKED')
        ? 'Too many failed attempts. Try again later.'
        : message.includes('EMAIL_VERIFICATION_REQUIRED')
        ? 'Verify your email address before signing in.'
        : message.includes('GUARDIAN')
        ? 'This account cannot sign in until guardian permission is active.'
        : 'Sign-in failed. Check your email and password.';
      return rerender(
        (c) => loginPage({ action, csrf: c, error: friendly, email }),
        401
      );
    }
  }

  @Post('token')
  @HttpCode(200)
  @Throttle(TOKEN_THROTTLE)
  async token(
    @Body() body: Record<string, unknown>,
    @Res({ passthrough: true }) res: Response
  ) {
    res.set({ 'Cache-Control': 'no-store', Pragma: 'no-cache' });
    const result = await this.rpc<
      { ok: true; body: unknown } | { ok: false; error: string }
    >(AuthCommands.OAuthServerToken, body ?? {});
    if (result.ok) return result.body;
    res.status(400);
    return { error: (result as { error: string }).error };
  }

  @Post('revoke')
  @HttpCode(200)
  @Throttle(TOKEN_THROTTLE)
  async revoke(
    @Body() body: Record<string, unknown>
  ): Promise<Record<string, never>> {
    try {
      await this.rpc(AuthCommands.OAuthServerRevoke, {
        token: body?.['token'],
        client_id: body?.['client_id'],
      });
    } catch {
      // Revocation always reports success to the caller.
    }
    return {};
  }

  @Get('jwks.json')
  async jwks(@Res({ passthrough: true }) res: Response) {
    res.set('Cache-Control', 'public, max-age=300');
    return this.rpc(AuthCommands.OAuthServerJwks, {});
  }
}

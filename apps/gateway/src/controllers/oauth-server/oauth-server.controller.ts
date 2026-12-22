import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Optional,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClientProxy } from '@nestjs/microservices';
import { Throttle } from '@nestjs/throttler';
import {
  AuthCommands,
  TUNER_DAEMON_OAUTH_CLIENT_ID,
  type TunerInstallation,
  RETUMBL_OAUTH_CLIENT_ID,
  ServiceTokens,
  TunerCommands,
} from '@optimistic-tanuki/constants';
import {
  LoginAccountBootstrapService,
  RegisterAccountBootstrapService,
} from '@optimistic-tanuki/auth-feature-account-bootstrap';
import {
  isApprovedAuthEmailSender,
  type AppRegistry,
} from '@optimistic-tanuki/app-registry-backend';
import type { RegisterRequest } from '@optimistic-tanuki/models';
import validator from 'validator';
import { ageAtRegistration } from '../authentication/age-at-registration';
import { GATEWAY_APP_REGISTRY } from '../registry/registry.controller';
import { renderOAuthClientTheme } from '@optimistic-tanuki/theme-models';
import { oauthClientLogo } from './oauth-client-logos';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';
import { firstValueFrom } from 'rxjs';
import {
  tunerConsentPage,
  tunerPairPage,
  type PairingView,
  deviceConfirmPage,
  deviceEntryPage,
  deviceResultPage,
  errorPage,
  loginPage,
  mfaPage,
  checkEmailPage,
  confirmEmailPage,
  registerPage,
  type PageTheme,
} from './oauth-server-pages';
import { OAuthServerSigner } from './oauth-server-signer';

const BASE = '/api/oauth';
const TUNER_COOKIE = 'ot_tuner_consent';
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
  'server_id',
  // Tuner Daemon pairing (install mode)
  'install',
  'client_name',
  'origin',
  'public_key',
  'listed',
  'proof',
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

// After sign-in the login page may only return to the device approval page.
const RETURN_PATTERN = /^\/api\/oauth\/device(\?[A-Za-z0-9=&%_-]{0,64})?$/;
const safeReturn = (value: unknown): string | null =>
  typeof value === 'string' && RETURN_PATTERN.test(value) ? value : null;

const PAGE_CSP =
  "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; frame-ancestors 'none'";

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

/** The OAuth client id and the profile appScope for Statocyst accounts. */
const STATOCYST_CLIENT_ID = 'statocyst';
const STATOCYST_PROFILE_SCOPE = 'statocyst';
/**
 * The profile appScope a Tuner server owner is resolved from. The social
 * service's Tuner actor lookup (tuner-social.controller.ts) only reads
 * 'client-interface' (or global) profiles.
 */
const TUNER_PROFILE_SCOPE = 'client-interface';
const OWNER_PROFILE_ERROR = 'owner_profile_unavailable';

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
    config: ConfigService,
    @Inject(LoginAccountBootstrapService)
    private readonly accountBootstrap: Pick<
      LoginAccountBootstrapService,
      'ensureAppProfile'
    >,
    @Inject(RegisterAccountBootstrapService)
    private readonly registerBootstrap: Pick<
      RegisterAccountBootstrapService,
      'register'
    >,
    @Inject(GATEWAY_APP_REGISTRY)
    private readonly appRegistry: AppRegistry,
    @Optional()
    @Inject(ServiceTokens.SOCIAL_SERVICE)
    private readonly socialClient?: ClientProxy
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
        // `same-origin`, not `no-referrer`: under `no-referrer` Chrome sends
        // `Origin: null` on the form's own POST, which the gateway's
        // cross-site mutation guard rejects (403). `same-origin` still keeps
        // the authorize query string from leaking to any other origin.
        'Referrer-Policy': 'same-origin',
      })
      .send(html);
  }

  private redirect(
    res: Response,
    status: 302 | 303,
    location: string,
    referrer: 'no-referrer' | 'same-origin' = 'no-referrer'
  ): void {
    res
      .status(status)
      .set({ 'Cache-Control': 'no-store', 'Referrer-Policy': referrer })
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
    if (!params.client_id || !params.redirect_uri) {
      return {
        valid: false,
        clientError: true,
        reason: 'Start sign-in from your app.',
      };
    }
    return this.rpc<{
      valid: boolean;
      reason?: string;
      clientError?: boolean;
      redirectError?: string;
      installation?: TunerInstallation;
      pairing?: PairingView;
    }>(AuthCommands.OAuthServerValidateAuthorize, params);
  }

  /** The approver's OT display name, shown to the server as its owner. */
  private async ownerName(account: string): Promise<string> {
    if (!this.socialClient) return '';
    const actor = await firstValueFrom(
      this.socialClient.send<{ name?: string }>(
        { cmd: TunerCommands.social },
        { account, action: 'actor' }
      )
    );
    return typeof actor?.name === 'string' ? actor.name : '';
  }

  /**
   * The approver's owner name for a Tuner pairing. Accounts that only signed in
   * to other apps have no client-interface profile yet, so create it first
   * (a no-op when present). Throws when the owner cannot be resolved.
   */
  private async tunerOwner(userId: string): Promise<string> {
    try {
      await this.accountBootstrap.ensureAppProfile(userId, TUNER_PROFILE_SCOPE);
      const owner = await this.ownerName(userId);
      if (owner) return owner;
    } catch {
      // Reported below as one specific error.
    }
    throw new Error(OWNER_PROFILE_ERROR);
  }

  private pairDigest(req: Request, params: AuthorizeParams, csrf: string) {
    return createHash('sha256')
      .update(
        JSON.stringify([
          'tuner-pair',
          req.cookies?.[SESSION_COOKIE],
          query(params),
          csrf,
        ])
      )
      .digest('hex');
  }

  private pairAction(params: AuthorizeParams) {
    return BASE + '/tuner-pair?' + query(params);
  }

  private pairingPage(
    req: Request,
    res: Response,
    params: AuthorizeParams,
    pairing: PairingView,
    error?: string,
    status = 200
  ) {
    const csrf = randomBytes(24).toString('base64url');
    const proof = this.signer.sign(
      'tuner-consent',
      this.pairDigest(req, params, csrf),
      CSRF_TTL_MS
    );
    res.cookie(TUNER_COOKIE, proof, this.cookieOptions(req, CSRF_TTL_MS));
    return this.page(
      res,
      status,
      tunerPairPage({
        theme: this.themeFor(params.client_id),
        csrf,
        action: this.pairAction(params),
        pairing,
        error,
      })
    );
  }

  /** Hosted-page theme for an OAuth client; device approval is the Statocyst relay's. */
  private themeFor(clientId: unknown, device = false): PageTheme {
    const id = device
      ? 'statocyst'
      : typeof clientId === 'string'
      ? clientId
      : undefined;
    return { ...renderOAuthClientTheme(id), logo: oauthClientLogo(id) };
  }

  /**
   * Theme for a device-code page: the code's own client when it is the Tuner
   * Daemon, otherwise the Statocyst relay's. The client is looked up
   * server-side from the code, never taken from the request.
   */
  private deviceThemeFor(clientId: unknown): PageTheme {
    return clientId === TUNER_DAEMON_OAUTH_CLIENT_ID
      ? this.themeFor(TUNER_DAEMON_OAUTH_CLIENT_ID)
      : this.themeFor(undefined, true);
  }

  private async deviceTheme(userCode: string): Promise<PageTheme> {
    if (!userCode) return this.deviceThemeFor(undefined);
    try {
      const found = await this.rpc<{ found: boolean; clientId?: string }>(
        AuthCommands.OAuthServerDeviceLookup,
        { user_code: userCode }
      );
      return this.deviceThemeFor(found?.found ? found.clientId : undefined);
    } catch {
      return this.deviceThemeFor(undefined);
    }
  }

  /** The user_code inside a validated /device return path, or ''. */
  private returnUserCode(returnTo: string | undefined): string {
    if (!returnTo) return '';
    try {
      const url = new URL(returnTo, 'http://localhost');
      return url.pathname === `${BASE}/device`
        ? this.deviceUserCode(Object.fromEntries(url.searchParams))
        : '';
    } catch {
      return '';
    }
  }

  /** Sign-up is offered by the Statocyst client only (not for device approval). */
  private registerHref(
    params: AuthorizeParams,
    device: boolean
  ): string | undefined {
    return !device && params.client_id === STATOCYST_CLIENT_ID
      ? `${BASE}/register?${query(params)}`
      : undefined;
  }

  /** The Statocyst auth-email sender, or null when sign-up email is not configured. */
  private emailApp() {
    const app = this.appRegistry.apps.find(
      (entry) => entry.appId === STATOCYST_CLIENT_ID
    );
    return app?.authEmail?.enabled &&
      app.authEmail.from &&
      isApprovedAuthEmailSender(app.authEmail.from)
      ? app
      : null;
  }

  /** Error code of an RPC failure ({ code } or a message containing it). */
  private rpcCode(error: unknown): string {
    if (error && typeof error === 'object' && 'code' in error) {
      const code = (error as { code: unknown }).code;
      if (typeof code === 'string') return code;
    }
    return errorText(error);
  }

  /** Validates the authorize request and that the client offers hosted sign-up. */
  private async signupParams(
    rawQuery: Record<string, unknown>,
    res: Response
  ): Promise<AuthorizeParams | null> {
    const params = pick(rawQuery);
    const check = await this.validate(params);
    if (!check.valid) {
      this.rejectAuthorize(res, params, check);
      return null;
    }
    if (params.client_id !== STATOCYST_CLIENT_ID) {
      this.page(
        res,
        400,
        errorPage(
          this.themeFor(params.client_id),
          'Creating an account is not available for this app.'
        )
      );
      return null;
    }
    return params;
  }

  @Get('register')
  async registerForm(
    @Query() rawQuery: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response
  ): Promise<void> {
    const params = await this.signupParams(rawQuery, res);
    if (!params) return;
    const csrf = randomBytes(24).toString('base64url');
    res.cookie(CSRF_COOKIE, csrf, this.cookieOptions(req, CSRF_TTL_MS));
    this.page(
      res,
      200,
      registerPage({
        theme: this.themeFor(params.client_id),
        action: `${BASE}/register?${query(params)}`,
        csrf,
        loginHref: `${BASE}/login?${query(params)}`,
      })
    );
  }

  @Post('register')
  @Throttle(LOGIN_THROTTLE)
  async registerSubmit(
    @Query() rawQuery: Record<string, unknown>,
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response
  ): Promise<void> {
    const params = await this.signupParams(rawQuery, res);
    if (!params) return;
    const theme = this.themeFor(params.client_id);
    if (!equal(req.cookies?.[CSRF_COOKIE], body?.['csrf'])) {
      return this.page(
        res,
        403,
        errorPage(theme, 'Your form expired. Go back and try again.')
      );
    }
    const text = (key: string, max = 256): string =>
      typeof body?.[key] === 'string'
        ? (body[key] as string).trim().slice(0, max)
        : '';
    const values = {
      fn: text('fn', 100),
      ln: text('ln', 100),
      email: text('email', 254).toLowerCase(),
      dateOfBirth: text('dateOfBirth', 10),
    };
    const password =
      typeof body?.['password'] === 'string' ? body['password'] : '';
    const confirm =
      typeof body?.['confirm'] === 'string' ? body['confirm'] : '';
    const loginHref = `${BASE}/login?${query(params)}`;
    const rerender = (error: string, status: number) => {
      const csrf = randomBytes(24).toString('base64url');
      res.cookie(CSRF_COOKIE, csrf, this.cookieOptions(req, CSRF_TTL_MS));
      this.page(
        res,
        status,
        registerPage({
          theme,
          action: `${BASE}/register?${query(params)}`,
          csrf,
          loginHref,
          error,
          values,
        })
      );
    };

    if (!values.fn || !values.ln || !validator.isEmail(values.email)) {
      return rerender('Enter your name and a valid email address.', 400);
    }
    if (!password || password !== confirm) {
      return rerender('The passwords do not match.', 400);
    }
    // Same age rules as Optimistic Tanuki registration: under 13 is refused.
    const age = ageAtRegistration(values.dateOfBirth);
    if (age === null) return rerender('Enter a valid date of birth.', 400);
    if (age < 13) {
      return rerender('Registration is unavailable under age 13.', 403);
    }
    if (age < 18) {
      // Guardian consent: the guardian attestation flow is Optimistic Tanuki and
      // Towne Square only for now, so a teen cannot complete sign-up here.
      return rerender(
        'People under 18 need a parent or guardian to give permission first, which is not available for Statocyst yet.',
        403
      );
    }
    const app = this.emailApp();
    if (!app) {
      return this.page(
        res,
        503,
        errorPage(theme, 'Creating an account is temporarily unavailable.')
      );
    }

    let verified = false;
    try {
      const result = await this.registerBootstrap.register(
        {
          fn: values.fn,
          ln: values.ln,
          email: values.email,
          password,
          confirm,
          bio: '',
        } as RegisterRequest,
        STATOCYST_PROFILE_SCOPE,
        'adult'
      );
      verified = !!result?.data?.user?.emailVerifiedAt;
    } catch {
      // Never echo why: that would reveal whether the address already exists.
      return rerender(
        'We could not create that account. If you already have one, sign in instead.',
        400
      );
    }
    if (verified) {
      return this.redirect(res, 303, `${loginHref}&verified=1`, 'same-origin');
    }

    let sendFailed = false;
    try {
      const sent = await this.rpc<{ sent?: boolean }>(
        AuthCommands.RequestEmailAuthAction,
        {
          email: values.email,
          purpose: 'verification',
          context: {
            appId: app.appId,
            appName: app.name,
            uiBaseUrl: app.uiBaseUrl,
            from: app.authEmail?.from,
            replyTo: app.authEmail?.replyTo,
            returnPath: '/',
            hostedAction: {
              clientId: STATOCYST_CLIENT_ID,
              query: query(params),
            },
          },
        }
      );
      sendFailed = sent?.sent === false;
    } catch {
      sendFailed = true;
    }
    res.clearCookie(CSRF_COOKIE, { path: BASE });
    this.page(res, 200, checkEmailPage({ theme, loginHref, sendFailed }));
  }

  /** The verification token as carried in the emailed link (opaque base64url). */
  private verifyToken(source: unknown): string | null {
    const value = (source as Record<string, unknown> | undefined)?.['token'];
    return typeof value === 'string' && /^[A-Za-z0-9_-]{16,128}$/.test(value)
      ? value
      : null;
  }

  /**
   * The emailed link lands here. Rendering must not consume the token: link
   * scanners and prefetchers follow GETs. Consuming takes the form POST below.
   */
  @Get('verify')
  async verifyForm(
    @Query() rawQuery: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response
  ): Promise<void> {
    const params = await this.signupParams(rawQuery, res);
    if (!params) return;
    const theme = this.themeFor(params.client_id);
    const token = this.verifyToken(rawQuery);
    if (!token) {
      return this.page(
        res,
        400,
        errorPage(theme, 'This confirmation link is not valid.')
      );
    }
    const csrf = randomBytes(24).toString('base64url');
    res.cookie(CSRF_COOKIE, csrf, this.cookieOptions(req, CSRF_TTL_MS));
    this.page(
      res,
      200,
      confirmEmailPage({
        theme,
        action: `${BASE}/verify?${query(params)}`,
        csrf,
        token,
      })
    );
  }

  @Post('verify')
  @Throttle(LOGIN_THROTTLE)
  async verifySubmit(
    @Query() rawQuery: Record<string, unknown>,
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response
  ): Promise<void> {
    const params = await this.signupParams(rawQuery, res);
    if (!params) return;
    const theme = this.themeFor(params.client_id);
    if (!equal(req.cookies?.[CSRF_COOKIE], body?.['csrf'])) {
      return this.page(
        res,
        403,
        errorPage(theme, 'Your form expired. Go back and try again.')
      );
    }
    const token = this.verifyToken(body);
    if (!token) {
      return this.page(
        res,
        400,
        errorPage(theme, 'This confirmation link is not valid.')
      );
    }
    try {
      await this.rpc(AuthCommands.ConfirmEmailVerification, { token });
    } catch (error) {
      const code = this.rpcCode(error);
      return this.page(
        res,
        400,
        errorPage(
          theme,
          code.includes('ACTION_TOKEN_EXPIRED')
            ? 'This confirmation link has expired. Sign in to request a new one.'
            : 'This confirmation link is not valid or was already used.'
        )
      );
    }
    res.clearCookie(CSRF_COOKIE, { path: BASE });
    this.redirect(
      res,
      303,
      `${BASE}/login?${query(params)}&verified=1`,
      'same-origin'
    );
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
        errorPage(
          this.themeFor(params.client_id),
          check.reason ?? 'This sign-in request is not valid.'
        )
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

  private consentDigest(
    req: Request,
    params: AuthorizeParams,
    installation: TunerInstallation,
    csrf: string
  ) {
    return createHash('sha256')
      .update(
        JSON.stringify([
          req.cookies?.[SESSION_COOKIE],
          query(params),
          installation.serverId,
          installation.origin,
          installation.name,
          installation.owner,
          installation.version,
          csrf,
        ])
      )
      .digest('hex');
  }

  @Post('tuner-consent')
  @Throttle(LOGIN_THROTTLE)
  async tunerConsent(
    @Query() rawQuery: Record<string, unknown>,
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response
  ): Promise<void> {
    const params = pick(rawQuery);
    const theme = this.themeFor(params.client_id);
    const userId = this.signer.verify('session', req.cookies?.[SESSION_COOKIE]);
    const proof = this.signer.verify(
      'tuner-consent',
      req.cookies?.[TUNER_COOKIE]
    );
    res.clearCookie(TUNER_COOKIE, { path: BASE });
    const invalid = () =>
      this.page(
        res,
        403,
        errorPage(theme, 'Start sign-in again from Tuner Daemon.')
      );
    const csrf = body?.['csrf'];
    const decision = body?.['decision'];
    if (
      params.client_id !== TUNER_DAEMON_OAUTH_CLIENT_ID ||
      !userId ||
      !proof ||
      typeof csrf !== 'string' ||
      (decision !== 'approve' && decision !== 'deny')
    )
      return invalid();
    const check = await this.validate(params);
    if (
      !check.valid ||
      !check.installation ||
      !params.redirect_uri ||
      !equal(proof, this.consentDigest(req, params, check.installation, csrf))
    )
      return invalid();
    if (decision === 'deny')
      return this.redirect(
        res,
        303,
        redirectTarget(params.redirect_uri, {
          error: 'access_denied',
          state: params.state,
        })
      );
    try {
      const { code, interactive } = await this.rpc<{
        code: string;
        interactive?: string;
      }>(AuthCommands.OAuthServerIssueCode, {
        userId,
        clientId: params.client_id,
        redirectUri: params.redirect_uri,
        codeChallenge: params.code_challenge,
        state: params.state,
        serverId: params.server_id,
        approvedInstallation: check.installation,
      });
      if (interactive)
        res.cookie('__Host-ot_tuner_' + params.server_id, interactive, {
          secure: true,
          httpOnly: true,
          sameSite: 'none',
          path: '/',
          maxAge: SESSION_TTL_MS,
        });
      return this.redirect(
        res,
        303,
        redirectTarget(params.redirect_uri, { code, state: params.state })
      );
    } catch {
      return this.page(
        res,
        503,
        errorPage(theme, 'Could not complete sign-in. Please try again.')
      );
    }
  }

  /** Approval of a browser-redirect pairing (install mode). */
  @Post('tuner-pair')
  @Throttle(LOGIN_THROTTLE)
  async tunerPair(
    @Query() rawQuery: Record<string, unknown>,
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response
  ): Promise<void> {
    const params = pick(rawQuery);
    const theme = this.themeFor(params.client_id);
    const userId = this.signer.verify('session', req.cookies?.[SESSION_COOKIE]);
    const proof = this.signer.verify(
      'tuner-consent',
      req.cookies?.[TUNER_COOKIE]
    );
    const csrf = body?.['csrf'];
    const decision = body?.['decision'];
    const invalid = () => {
      res.clearCookie(TUNER_COOKIE, { path: BASE });
      return this.page(
        res,
        403,
        errorPage(theme, 'Start pairing again from Tuner Daemon.')
      );
    };
    if (
      params.client_id !== TUNER_DAEMON_OAUTH_CLIENT_ID ||
      params.install !== '1' ||
      !userId ||
      !proof ||
      typeof csrf !== 'string' ||
      (decision !== 'approve' && decision !== 'deny')
    )
      return invalid();
    const check = await this.validate(params);
    if (
      !check.valid ||
      !check.pairing ||
      !params.redirect_uri ||
      !equal(proof, this.pairDigest(req, params, csrf))
    )
      return invalid();
    if (decision === 'deny') {
      res.clearCookie(TUNER_COOKIE, { path: BASE });
      return this.redirect(
        res,
        303,
        redirectTarget(params.redirect_uri, {
          error: 'access_denied',
          state: params.state,
        })
      );
    }
    const listed = body?.['listed'] === 'true';
    try {
      const owner = await this.tunerOwner(userId);
      const { code } = await this.rpc<{ code: string }>(
        AuthCommands.OAuthServerIssueCode,
        {
          userId,
          clientId: params.client_id,
          redirectUri: params.redirect_uri,
          codeChallenge: params.code_challenge,
          install: { params, owner, listed },
        }
      );
      res.clearCookie(TUNER_COOKIE, { path: BASE });
      return this.redirect(
        res,
        303,
        redirectTarget(params.redirect_uri, { code, state: params.state })
      );
    } catch (error) {
      const message = this.pairingError(errorText(error));
      // The approver can retry (for example as Unlisted) with a fresh form.
      return this.pairingPage(
        req,
        res,
        params,
        { ...check.pairing, listed },
        message,
        400
      );
    }
  }

  private pairingError(message: string): string {
    const code = message.toLowerCase();
    return code.includes(OWNER_PROFILE_ERROR)
      ? 'We could not set up your Optimistic Tanuki profile for this server. Please try again.'
      : code.includes('listed_unreachable')
      ? 'Optimistic Tanuki could not reach this server over HTTPS to confirm its key. Choose Unlisted, or check that the server is online.'
      : code.includes('origin_in_use')
      ? 'This address is registered to another Optimistic Tanuki account. Sign in as that account to re-pair it, or revoke it there.'
      : code.includes('key_in_use')
      ? 'This server key is registered to another Optimistic Tanuki account. Sign in as that account to re-pair it, or revoke it there.'
      : 'Could not connect this server. Please try again.';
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
      if (
        params.client_id === TUNER_DAEMON_OAUTH_CLIENT_ID &&
        params.install === '1'
      ) {
        if (!check.pairing)
          return this.page(
            res,
            403,
            errorPage(
              this.themeFor(params.client_id),
              'Unknown Tuner pairing request.'
            )
          );
        return this.pairingPage(req, res, params, check.pairing);
      }
      if (params.client_id === TUNER_DAEMON_OAUTH_CLIENT_ID) {
        const theme = this.themeFor(params.client_id);
        if (!check.installation)
          return this.page(
            res,
            403,
            errorPage(theme, 'Unknown Tuner installation.')
          );
        const csrf = randomBytes(24).toString('base64url');
        const proof = this.signer.sign(
          'tuner-consent',
          this.consentDigest(req, params, check.installation, csrf),
          CSRF_TTL_MS
        );
        res.cookie(TUNER_COOKIE, proof, this.cookieOptions(req, CSRF_TTL_MS));
        return this.page(
          res,
          200,
          tunerConsentPage({
            theme,
            csrf,
            installation: check.installation,
            action: BASE + '/tuner-consent?' + query(params),
          })
        );
      }
      // This path covers fresh logins and browsers with an existing OT session.
      if (params.client_id === RETUMBL_OAUTH_CLIENT_ID) {
        try {
          await this.accountBootstrap.ensureAppProfile(
            userId,
            RETUMBL_OAUTH_CLIENT_ID
          );
        } catch {
          return this.page(
            res,
            503,
            errorPage(
              this.themeFor(params.client_id),
              'We could not set up your blog profile. Please try again.'
            )
          );
        }
      }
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
    const returnTo = safeReturn(rawQuery?.['return']);
    if (!returnTo) {
      const check = await this.validate(params);
      if (!check.valid) return this.rejectAuthorize(res, params, check);
    }
    const csrf = randomBytes(24).toString('base64url');
    res.cookie(CSRF_COOKIE, csrf, this.cookieOptions(req, CSRF_TTL_MS));
    this.page(
      res,
      200,
      loginPage({
        theme: returnTo
          ? await this.deviceTheme(this.returnUserCode(returnTo))
          : this.themeFor(params.client_id),
        action: returnTo
          ? `${BASE}/login?return=${encodeURIComponent(returnTo)}`
          : `${BASE}/login?${query(params)}`,
        csrf,
        subject: returnTo ? 'approve a device' : undefined,
        registerHref: this.registerHref(params, !!returnTo),
        notice:
          !returnTo && rawQuery?.['verified'] === '1'
            ? 'Your email address is confirmed. Sign in to continue.'
            : undefined,
      })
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
    const returnTo = safeReturn(rawQuery?.['return']);
    if (!returnTo) {
      const check = await this.validate(params);
      if (!check.valid) return this.rejectAuthorize(res, params, check);
    }

    const theme = returnTo
      ? await this.deviceTheme(this.returnUserCode(returnTo))
      : this.themeFor(params.client_id);
    const action = returnTo
      ? `${BASE}/login?return=${encodeURIComponent(returnTo)}`
      : `${BASE}/login?${query(params)}`;
    if (!equal(req.cookies?.[CSRF_COOKIE], body?.['csrf'])) {
      return this.page(
        res,
        403,
        errorPage(theme, 'Your sign-in form expired. Go back and try again.')
      );
    }
    // The form token is single-purpose per page load; mint a fresh one for any re-render.
    const csrf = randomBytes(24).toString('base64url');
    const rerender = (html: (csrf: string) => string, status = 200) => {
      res.cookie(CSRF_COOKIE, csrf, this.cookieOptions(req, CSRF_TTL_MS));
      this.page(res, status, html(csrf));
    };
    const complete = async (userId: string) => {
      // Statocyst accounts have their own app-scoped profile, like every other
      // OT app: the first Statocyst sign-in of an existing OT user creates it
      // (a no-op afterwards). The device approval page is not a sign-in.
      if (!returnTo && params.client_id === STATOCYST_CLIENT_ID) {
        try {
          await this.accountBootstrap.ensureAppProfile(
            userId,
            STATOCYST_PROFILE_SCOPE
          );
        } catch {
          return this.page(
            res,
            500,
            errorPage(
              theme,
              'We could not set up your Statocyst profile. Please try again.'
            )
          );
        }
      }
      res.cookie(
        SESSION_COOKIE,
        this.signer.sign('session', userId, SESSION_TTL_MS),
        this.cookieOptions(req, SESSION_TTL_MS)
      );
      res.clearCookie(CSRF_COOKIE, { path: BASE });
      // authorize issues the code and redirects to the client's redirect_uri.
      this.redirect(res, 303, returnTo ?? `${BASE}/authorize?${query(params)}`);
    };

    if (body?.['step'] === 'mfa') {
      const userId = this.signer.verify('mfa-ticket', body['ticket']);
      if (!userId) {
        return rerender(
          (c) =>
            loginPage({
              theme,
              action,
              csrf: c,
              registerHref: this.registerHref(params, !!returnTo),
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
        return await complete(userId);
      } catch (error) {
        const locked = errorText(error).includes('ACCOUNT_LOCKED');
        return rerender(
          (c) =>
            mfaPage({
              theme,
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
            theme,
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
      return await complete(result.userId);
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
        (c) =>
          loginPage({
            theme,
            action,
            csrf: c,
            registerHref: this.registerHref(params, !!returnTo),
            error: friendly,
            email,
          }),
        401
      );
    }
  }

  @Post('device/code')
  @HttpCode(200)
  @Throttle(TOKEN_THROTTLE)
  async deviceCode(
    @Body() body: Record<string, unknown>,
    @Res({ passthrough: true }) res: Response
  ) {
    res.set({ 'Cache-Control': 'no-store', Pragma: 'no-cache' });
    const result = await this.rpc<
      { ok: true; body: unknown } | { ok: false; error: string }
    >(AuthCommands.OAuthServerDeviceCode, {
      client_id: body?.['client_id'],
      client_name: body?.['client_name'],
      // Statocyst requests keep their exact payload.
      ...(body?.['client_id'] === TUNER_DAEMON_OAUTH_CLIENT_ID
        ? {
            install: body?.['install'],
            origin: body?.['origin'],
            public_key: body?.['public_key'],
            proof: body?.['proof'],
            listed: body?.['listed'],
          }
        : {}),
    });
    if (result.ok) return result.body;
    res.status(400);
    return { error: (result as { error: string }).error };
  }

  private deviceUserCode(source: unknown): string {
    const value = (source as Record<string, unknown> | undefined)?.[
      'user_code'
    ];
    return typeof value === 'string' ? value.slice(0, 32) : '';
  }

  private deviceLoginRedirect(res: Response, userCode: string): void {
    const target = `${BASE}/device${
      userCode ? `?user_code=${encodeURIComponent(userCode)}` : ''
    }`;
    this.redirect(
      res,
      302,
      `${BASE}/login?return=${encodeURIComponent(target)}`
    );
  }

  private deviceSession(req: Request): string | null {
    return this.signer.verify('session', req.cookies?.[SESSION_COOKIE]);
  }

  private async renderDevicePage(
    req: Request,
    res: Response,
    userCode: string,
    error?: string,
    status = 200
  ): Promise<void> {
    let theme = this.themeFor(undefined, true);
    const csrf = randomBytes(24).toString('base64url');
    res.cookie(CSRF_COOKIE, csrf, this.cookieOptions(req, CSRF_TTL_MS));
    if (userCode) {
      const found = await this.rpc<{
        found: boolean;
        clientId?: string;
        clientName?: string;
        pairing?: Omit<PairingView, 'name'>;
      }>(AuthCommands.OAuthServerDeviceLookup, { user_code: userCode });
      if (found.found) {
        theme = this.deviceThemeFor(found.clientId);
        return this.page(
          res,
          status,
          deviceConfirmPage({
            theme,
            action: `${BASE}/device`,
            csrf,
            userCode,
            clientName: found.clientName ?? '',
            ...(found.pairing
              ? {
                  pairing: {
                    ...found.pairing,
                    name: found.clientName ?? '',
                  },
                  error,
                }
              : {}),
          })
        );
      }
      error = 'That code was not recognised or has expired.';
      status = 404;
    }
    this.page(
      res,
      status,
      deviceEntryPage({ theme, action: `${BASE}/device`, csrf, error })
    );
  }

  @Get('device')
  async deviceForm(
    @Query() rawQuery: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response
  ): Promise<void> {
    const userCode = this.deviceUserCode(rawQuery);
    if (!this.deviceSession(req)) {
      return this.deviceLoginRedirect(res, userCode);
    }
    await this.renderDevicePage(req, res, userCode);
  }

  @Post('device')
  @Throttle(LOGIN_THROTTLE)
  async deviceSubmit(
    @Body() body: Record<string, unknown>,
    @Req() req: Request,
    @Res() res: Response
  ): Promise<void> {
    const userId = this.deviceSession(req);
    const userCode = this.deviceUserCode(body);
    if (!userId) return this.deviceLoginRedirect(res, userCode);
    // Looked up before the decision consumes the code.
    const theme = await this.deviceTheme(userCode);
    if (!equal(req.cookies?.[CSRF_COOKIE], body?.['csrf'])) {
      return this.page(
        res,
        403,
        errorPage(theme, 'Your form expired. Go back and try again.')
      );
    }
    const decision = body?.['decision'];
    if (decision !== 'approve' && decision !== 'deny') {
      // Code-entry step: show the confirmation for the typed code.
      return this.renderDevicePage(req, res, userCode);
    }
    // Only a Tuner Daemon pairing carries these; Statocyst payloads are unchanged.
    const install = body?.['install'] === '1' && decision === 'approve';
    let owner = '';
    if (install) {
      try {
        owner = await this.tunerOwner(userId);
      } catch (error) {
        return this.renderDevicePage(
          req,
          res,
          userCode,
          this.pairingError(errorText(error)),
          400
        );
      }
    }
    const result = await this.rpc<{ ok: boolean; error?: string }>(
      AuthCommands.OAuthServerDeviceDecide,
      {
        user_code: userCode,
        userId,
        approve: decision === 'approve',
        ...(install
          ? {
              owner,
              listed: body?.['listed'] === 'true',
            }
          : {}),
      }
    );
    if (install && !result.ok && result.error) {
      // Keep the request pending so the approver can retry, for example as Unlisted.
      return this.renderDevicePage(
        req,
        res,
        userCode,
        this.pairingError(result.error),
        400
      );
    }
    res.clearCookie(CSRF_COOKIE, { path: BASE });
    if (!result.ok) {
      return this.page(
        res,
        400,
        errorPage(
          theme,
          'That code was not recognised, has expired, or was already used.'
        )
      );
    }
    this.page(
      res,
      200,
      deviceResultPage({
        theme,
        approved: decision === 'approve',
      })
    );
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
    const error = (result as { error: string }).error;
    res.status(error === 'temporarily_unavailable' ? 503 : 400);
    return { error };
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

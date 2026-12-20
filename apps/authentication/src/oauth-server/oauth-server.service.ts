import {
  activate,
  manage,
  pendingConsent,
  register,
  registerPaired,
} from './tuner-registration';
import {
  CONNECT_CALLBACK_PATH,
  PairingRequest,
  checkProof,
  cleanKey,
  cleanOrigin,
  flag,
  loadRequest,
  newRequest,
  saveRequest,
  spendNonce,
} from './tuner-pairing';
import {
  byOrigin,
  digest,
  enabled,
  Installation,
  server as loadServer,
} from '@optimistic-tanuki/tuner-server';
import { tunerInstallations, installationBinding } from './tuner-installations';
import { resolveOAuthIssuer } from './oauth-issuer';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  createHash,
  hkdfSync,
  randomBytes,
  randomUUID,
  sign,
  verify,
  timingSafeEqual,
} from 'node:crypto';
import { LessThan, Repository } from 'typeorm';
import {
  IDENTITY_OAUTH_CLIENTS,
  RETUMBL_OAUTH_CLIENT_ID,
  TUNER_DAEMON_OAUTH_CLIENT_ID,
  type TunerInstallation,
  STATOCYST_OAUTH_CLIENT_ID,
  statocystRedirectUris,
  SANCTUARY_CLIENT_ID,
  sanctuaryRedirects,
} from '@optimistic-tanuki/constants';
import { AccountDeletionFenceService } from '../account-deletion/account-deletion-fence.service';
import { UserEntity } from '../user/entities/user.entity';
import { OAuthAuthorizationCodeEntity } from './entities/oauth-authorization-code.entity';
import { OAuthDeviceCodeEntity } from './entities/oauth-device-code.entity';
import { OAuthRefreshTokenEntity } from './entities/oauth-refresh-token.entity';
import { loadOAuthSigningKey, OAuthSigningKey } from './oauth-server.keys';

export const OAUTH_SIGNING_KEY = 'OAUTH_SIGNING_KEY';

export const STATOCYST_CLIENT_ID = STATOCYST_OAUTH_CLIENT_ID;
export const STATOCYST_AUDIENCE = 'statocyst';
export const STATOCYST_SCOPE = 'statocyst';
export const AUTHORIZATION_CODE_TTL_MS = 60_000;
export const ACCESS_TOKEN_TTL_S = 900;
export const REFRESH_TOKEN_TTL_MS = 90 * 24 * 60 * 60 * 1000;

export const DEVICE_CODE_TTL_S = 600;
export const DEVICE_POLL_INTERVAL_S = 5;
export const PAIRING_ASSERTION_TTL_S = 120;
export const PAIRING_AUDIENCE = 'statocyst-pair';
export const PAIRING_ASSERTION_TYP = 'statocyst-pair+jwt';
export const GRANT_DEVICE_CODE = 'urn:ietf:params:oauth:grant-type:device_code';
export const GRANT_PAIRING = 'urn:statocyst:params:oauth:grant-type:pairing';
export const GRANT_JELLYFIN_ASSERTION =
  'urn:statocyst:params:oauth:grant-type:jellyfin-assertion';
export const GRANT_VAULT_KEY =
  'urn:statocyst:params:oauth:grant-type:vault-key';
export const JELLYFIN_ASSERTION_TTL_S = 60;
export const JELLYFIN_ASSERTION_TYP = 'statocyst-jellyfin+jwt';
export const VAULT_KEY_ID = 'v1';
const VAULT_SECRET_MIN_BYTES = 32;
const JELLYFIN_SERVER_ID_PATTERN = /^[0-9a-f]{32}$/;
// No vowels and no look-alike characters, so codes read aloud and type cleanly.
const USER_CODE_ALPHABET = 'BCDFGHJKLMNPQRSTVWXZ';
const CONNECTOR_ID_MAX = 128;

const CHALLENGE_PATTERN = /^[A-Za-z0-9_-]{43,128}$/;
const VERIFIER_PATTERN = /^[A-Za-z0-9._~-]{43,128}$/;

export type OAuthTokenError =
  | 'invalid_request'
  | 'invalid_grant'
  | 'unsupported_grant_type'
  | 'invalid_client'
  | 'authorization_pending'
  | 'slow_down'
  | 'access_denied'
  | 'expired_token'
  | 'temporarily_unavailable';

export type OAuthFailure = { ok: false; error: OAuthTokenError };

export interface OAuthTokenResponse {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  refresh_token: string;
  scope: string;
}

export interface OAuthDeviceTokenResponse {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  scope: string;
}

export interface OAuthPairingResponse {
  pairing_assertion: string;
  refresh_token: string;
}

export interface OAuthJellyfinAssertionResponse {
  jellyfin_assertion: string;
  refresh_token: string;
}

export interface OAuthVaultKeyResponse {
  vault_key: string;
  vault_key_id: string;
  refresh_token: string;
}

/** Install mode only: no access or refresh token is issued. */
export interface OAuthInstallationResponse {
  token_type: 'tuner_installation';
  installation: {
    server_id: string;
    issuer: string;
    origin: string;
    listed: boolean;
    /** `id` is the owner account id, the same value as `sub` in viewer tokens. */
    owner: { handle: string; id: string };
  };
}

export type OAuthTokenBody =
  | OAuthInstallationResponse
  | OAuthTokenResponse
  | OAuthDeviceTokenResponse
  | OAuthPairingResponse
  | OAuthJellyfinAssertionResponse
  | OAuthVaultKeyResponse;

export interface AuthorizeParams {
  response_type?: string;
  client_id?: string;
  redirect_uri?: string;
  code_challenge?: string;
  code_challenge_method?: string;
  state?: string;
  server_id?: string;
  /** Tuner pairing (install mode), `tuner-daemon` only. */
  install?: string;
  client_name?: string;
  origin?: string;
  public_key?: string;
  listed?: string;
  proof?: string;
}

const sha256Hex = (value: string) =>
  createHash('sha256').update(value).digest('hex');

const codeHash = (code: string, installation?: TunerInstallation) =>
  sha256Hex(
    installation ? code + ':' + installationBinding(installation) : code
  );

const safeEqual = (a: string, b: string) => {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};

const normalizeUserCode = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const code = value.replace(/[\s-]/g, '').toUpperCase();
  return code.length === 8 &&
    [...code].every((c) => USER_CODE_ALPHABET.includes(c))
    ? code
    : null;
};

const newUserCode = (): string => {
  let out = '';
  // Rejection sampling keeps the 20-letter alphabet unbiased.
  while (out.length < 8) {
    for (const byte of randomBytes(16)) {
      if (byte < 240 && out.length < 8) {
        out += USER_CODE_ALPHABET[byte % USER_CODE_ALPHABET.length];
      }
    }
  }
  return `${out.slice(0, 4)}-${out.slice(4)}`;
};

const cleanClientName = (value: unknown): string => {
  const name =
    typeof value === 'string'
      ? [...value]
          .map((c) =>
            c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127 ? ' ' : c
          )
          .join('')
          .replace(/\s+/g, ' ')
          .trim()
      : '';
  return (name || 'Statocyst device').slice(0, 100);
};

/** Stable failure code for a pairing approval. */
const pairingFailure = (error: unknown) => {
  const message = error instanceof Error ? error.message : '';
  return message === 'LISTED_UNREACHABLE'
    ? 'LISTED_UNREACHABLE'
    : message === 'Origin in use'
    ? 'ORIGIN_IN_USE'
    : message === 'Key in use'
    ? 'KEY_IN_USE'
    : 'PAIRING_FAILED';
};

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.length > 0 ? value : undefined;

@Injectable()
export class OAuthServerService {
  private readonly logger = new Logger(OAuthServerService.name);
  private readonly sanctuaryUris: Set<string>;
  private readonly identityRedirects = new Map<string, ReadonlySet<string>>(
    Array.from(IDENTITY_OAUTH_CLIENTS, ([id, uris]) => [id, new Set(uris)])
  );
  private readonly tuners: ReadonlyMap<string, TunerInstallation>;
  private readonly redirectUris: Set<string>;

  constructor(
    private readonly config: ConfigService,
    @Inject(getRepositoryToken(OAuthAuthorizationCodeEntity))
    private readonly codes: Repository<OAuthAuthorizationCodeEntity>,
    @Inject(getRepositoryToken(OAuthRefreshTokenEntity))
    private readonly refreshTokens: Repository<OAuthRefreshTokenEntity>,
    @Inject(getRepositoryToken(OAuthDeviceCodeEntity))
    private readonly deviceCodes: Repository<OAuthDeviceCodeEntity>,
    @Inject(getRepositoryToken(UserEntity))
    private readonly users: Repository<UserEntity>,
    private readonly fence: AccountDeletionFenceService,
    @Inject(OAUTH_SIGNING_KEY)
    private readonly signingKey: OAuthSigningKey | null
  ) {
    this.sanctuaryUris = sanctuaryRedirects(
      this.config.get<string>('OT_OAUTH_SANCTUARY_EXTRA_REDIRECTS')
    );
    const blogRedirects = new Set<string>();
    const redirects =
      this.config.get<string>('OT_OAUTH_RETUMBL_REDIRECTS') ?? '';
    for (const uri of redirects
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean)) {
      const url = new URL(uri);
      const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
      if (
        uri !== url.origin + '/api/auth/ot/callback' ||
        !(url.protocol === 'https:' || (local && url.protocol === 'http:'))
      ) {
        throw new Error('Invalid registered reTumbl callback');
      }
      blogRedirects.add(uri);
    }
    if (blogRedirects.size) {
      this.identityRedirects.set(RETUMBL_OAUTH_CLIENT_ID, blogRedirects);
    }
    this.tuners = tunerInstallations(
      this.config.get<string>('OT_OAUTH_TUNER_INSTALLATIONS')
    );
    if (this.tuners.size)
      this.identityRedirects.set(
        TUNER_DAEMON_OAUTH_CLIENT_ID,
        new Set(this.tuners.keys())
      );
    this.redirectUris = statocystRedirectUris(
      this.config.get<string>('OT_OAUTH_STATOCYST_EXTRA_REDIRECTS') ??
        process.env['OT_OAUTH_STATOCYST_EXTRA_REDIRECTS']
    );
  }

  /** The signing key; only called on paths that `token()` gates on its presence. */
  private get key(): OAuthSigningKey {
    if (!this.signingKey)
      throw new Error('Statocyst OAuth signing key is not configured');
    return this.signingKey;
  }

  static createSigningKey(): OAuthSigningKey | null {
    return loadOAuthSigningKey();
  }

  get issuer(): string {
    return resolveOAuthIssuer(this.config.get<string>('OT_OAUTH_ISSUER'));
  }

  async sanctuaryActor(token: string) {
    const actor = await this.actor(token, SANCTUARY_CLIENT_ID);
    return actor ? { userId: actor.userId } : null;
  }

  async statocystActor(token: string) {
    return this.actor(token, STATOCYST_CLIENT_ID);
  }

  private async actor(token: string, client: string) {
    if (!this.signingKey || typeof token !== 'string' || token.length > 8192)
      return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, payload, signature] = parts;
    let subject: string;
    let familyId: string | undefined;
    try {
      if (
        !verify(
          null,
          Buffer.from(header + '.' + payload),
          this.key.publicKey,
          Buffer.from(signature, 'base64url')
        )
      )
        return null;
      const h = JSON.parse(Buffer.from(header, 'base64url').toString());
      const c = JSON.parse(Buffer.from(payload, 'base64url').toString());
      if (
        h.alg !== 'EdDSA' ||
        h.typ !== 'JWT' ||
        h.kid !== this.key.kid ||
        c.iss !== this.issuer ||
        c.aud !== client ||
        c.client_id !== client ||
        !Number.isSafeInteger(c.exp) ||
        c.exp <= Date.now() / 1000 ||
        typeof c.sub !== 'string' ||
        !c.sub
      )
        return null;
      subject = c.sub;
      if (client === STATOCYST_CLIENT_ID) {
        // Playlists require a revocable user session. Pairing-only grants
        // and pre-upgrade access tokens must not bypass a family revocation.
        if (typeof c.sid !== 'string' || !c.sid) return null;
        familyId = c.sid;
      }
    } catch {
      return null;
    }
    if (familyId) {
      const session = await this.refreshTokens.findOne({
        where: { familyId, userId: subject, clientId: client },
        order: { createdAt: 'DESC' },
      });
      if (
        !session ||
        session.revokedAt ||
        session.expiresAt.getTime() <= Date.now()
      )
        return null;
    }
    const user = await this.activeUser(subject);
    return user ? { userId: user.id, email: user.email } : null;
  }

  jwks() {
    return { keys: this.signingKey ? [this.signingKey.jwk] : [] };
  }

  /**
   * Client and redirect_uri are validated before anything else. A failure here
   * must never be answered with a redirect.
   */
  private redirectsFor(clientId: string | undefined) {
    switch (clientId) {
      case STATOCYST_CLIENT_ID:
        return this.redirectUris;
      case SANCTUARY_CLIENT_ID:
        return this.sanctuaryUris;
      default:
        return this.identityRedirects.get(clientId ?? '');
    }
  }

  async manageTuner({
    account,
    owner,
    body,
  }: {
    account: string;
    owner: string;
    body: any;
  }) {
    await this.fence.assertActiveAccount(account);
    if (body.action === 'register') {
      if (this.tuners.has(body.origin + '/api/auth/ot/callback'))
        throw Error('Already configured');
      return register(this.issuer, account, owner, body);
    }
    return manage(account, body);
  }

  private async registration(client?: string, uri?: string) {
    const suffix = '/api/auth/ot/callback';
    if (
      client !== TUNER_DAEMON_OAUTH_CLIENT_ID ||
      !uri?.endsWith(suffix) ||
      this.tuners.has(uri) ||
      !enabled()
    )
      return;
    const origin = uri.slice(0, -suffix.length);
    const s = await byOrigin(origin);
    return s?.origin === origin ? s : undefined;
  }

  async validateRegistered(params: AuthorizeParams) {
    if (
      params.client_id === TUNER_DAEMON_OAUTH_CLIENT_ID &&
      params.install === '1'
    )
      return this.validateInstall(params);
    return this.validateAuthorizeRequest(
      params,
      await this.registration(params.client_id, params.redirect_uri)
    );
  }

  validateAuthorizeRequest(
    params: AuthorizeParams,
    registered?: Installation
  ): {
    valid: boolean;
    reason?: string;
    clientError?: boolean;
    redirectError?: string;
    installation?: TunerInstallation;
  } {
    const redirects = registered
      ? new Set([registered.origin + '/api/auth/ot/callback'])
      : this.redirectsFor(params.client_id);
    if (!redirects) {
      return { valid: false, clientError: true, reason: 'Unknown client.' };
    }
    if (!params.redirect_uri || !redirects.has(params.redirect_uri)) {
      return {
        valid: false,
        clientError: true,
        reason: 'The redirect URI is not registered for this client.',
      };
    }
    const installation =
      params.client_id === TUNER_DAEMON_OAUTH_CLIENT_ID
        ? registered
          ? {
              serverId: registered.serverId,
              owner: registered.owner,
              origin: registered.origin,
              name: registered.name,
              version: registered.version,
            }
          : this.tuners.get(params.redirect_uri)
        : undefined;
    if (
      params.client_id === TUNER_DAEMON_OAUTH_CLIENT_ID &&
      (!installation ||
        installation.serverId !== params.server_id ||
        !params.state ||
        !CHALLENGE_PATTERN.test(params.state))
    ) {
      return {
        valid: false,
        clientError: true,
        reason: 'Invalid Tuner sign-in request.',
      };
    }
    // The redirect is trusted from here on, so protocol errors may use it.
    if (params.response_type !== 'code') {
      return { valid: false, redirectError: 'unsupported_response_type' };
    }
    if (
      params.code_challenge_method !== 'S256' ||
      !params.code_challenge ||
      !CHALLENGE_PATTERN.test(params.code_challenge)
    ) {
      return { valid: false, redirectError: 'invalid_request' };
    }
    return installation ? { valid: true, installation } : { valid: true };
  }

  /**
   * Install-mode authorize request. The start proof is short-lived but the
   * approver may take minutes to sign in, so the first valid request records
   * the pairing (spending the proof nonce) and later requests must match it.
   */
  private async validateInstall(params: AuthorizeParams): Promise<{
    valid: boolean;
    reason?: string;
    clientError?: boolean;
    redirectError?: string;
    pairing?: PairingRequest;
  }> {
    const invalid = (reason = 'Invalid Tuner pairing request.') => ({
      valid: false,
      clientError: true,
      reason,
    });
    const origin = cleanOrigin(params.origin);
    const key = cleanKey(params.public_key);
    if (!enabled()) return invalid('Tuner pairing is not available right now.');
    if (
      !origin ||
      !key ||
      params.redirect_uri !== origin + CONNECT_CALLBACK_PATH ||
      !/^[-\w]{16,128}$/.test(params.state ?? '')
    )
      return invalid();
    const check = { issuer: this.issuer, origin, key };
    const nonce = checkProof(params.proof, { ...check, ignoreExpiry: true });
    if (!nonce) return invalid();
    const pairing = {
      ...newRequest({
        name: params.client_name,
        origin,
        key,
        listed: params.listed,
      }),
      redirectUri: params.redirect_uri,
      state: params.state,
      codeChallenge: params.code_challenge,
    };
    try {
      const known = await loadRequest<PairingRequest & { done?: boolean }>(
        'req',
        nonce
      );
      if (known) {
        if (
          known.done ||
          JSON.stringify({ ...known, done: undefined }) !==
            JSON.stringify(pairing)
        )
          return invalid();
      } else if (
        !checkProof(params.proof, check) ||
        !(await saveRequest('req', nonce, pairing, true))
      )
        return invalid();
    } catch {
      return invalid('Tuner pairing is not available right now.');
    }
    if (params.response_type !== 'code')
      return { valid: false, redirectError: 'unsupported_response_type' };
    if (
      params.code_challenge_method !== 'S256' ||
      !params.code_challenge ||
      !CHALLENGE_PATTERN.test(params.code_challenge)
    )
      return { valid: false, redirectError: 'invalid_request' };
    return { valid: true, pairing };
  }

  private async issueInstallCode(input: {
    userId: string;
    clientId: string;
    redirectUri: string;
    codeChallenge: string;
    install: { params: AuthorizeParams; owner: string; listed: boolean };
  }): Promise<{ code: string }> {
    const { params, owner } = input.install;
    const check = await this.validateInstall({
      ...params,
      response_type: 'code',
      client_id: TUNER_DAEMON_OAUTH_CLIENT_ID,
      install: '1',
      redirect_uri: input.redirectUri,
      code_challenge: input.codeChallenge,
      code_challenge_method: 'S256',
    });
    if (!check.valid || !check.pairing) throw new Error('Invalid pairing');
    await this.fence.assertActiveAccount(input.userId);
    const { pairing } = check;
    let paired: Awaited<ReturnType<typeof registerPaired>>;
    try {
      paired = await registerPaired(
        this.issuer,
        input.userId,
        owner,
        pairing,
        !!pairing.origin && !!input.install.listed
      );
    } catch (error) {
      // Plain errors do not survive the transport; the gateway maps these codes.
      throw new RpcException(pairingFailure(error));
    }
    const code = randomBytes(32).toString('base64url');
    await this.codes.save(
      this.codes.create({
        codeHash: codeHash(code),
        clientId: input.clientId,
        redirectUri: input.redirectUri,
        codeChallenge: input.codeChallenge,
        userId: input.userId,
        familyId: randomUUID(),
        expiresAt: new Date(Date.now() + AUTHORIZATION_CODE_TTL_MS),
        usedAt: null,
      })
    );
    await saveRequest(
      'code',
      code,
      { serverId: paired.serverId, key: pairing.key, origin: pairing.origin },
      false,
      120
    );
    // The request is single use from here on.
    const nonce = checkProof(params.proof, {
      issuer: this.issuer,
      origin: pairing.origin,
      key: pairing.key,
      ignoreExpiry: true,
    });
    if (nonce) await saveRequest('req', nonce, { ...pairing, done: true });
    return { code };
  }

  private async installationResult(
    serverId: string
  ): Promise<OAuthInstallationResponse | null> {
    const s = await loadServer(serverId);
    if (!s) return null;
    return {
      token_type: 'tuner_installation',
      installation: {
        server_id: s.serverId,
        issuer: this.issuer,
        origin: s.origin,
        listed: s.listed,
        owner: { handle: s.owner, id: s.ownerId },
      },
    };
  }

  /** Install-mode code exchange: needs a proof bound to this code. */
  private async exchangeInstallCode(
    body: Record<string, unknown>
  ): Promise<{ ok: true; body: OAuthInstallationResponse } | OAuthFailure> {
    const code = text(body['code']);
    const redirectUri = text(body['redirect_uri']);
    const verifier = text(body['code_verifier']);
    if (!code || !redirectUri || !verifier)
      return { ok: false, error: 'invalid_request' };
    const fail = { ok: false, error: 'invalid_grant' } as const;
    if (!enabled()) return { ok: false, error: 'temporarily_unavailable' };
    const rec = await loadRequest<{
      serverId: string;
      key: string;
      origin: string;
    }>('code', code);
    if (!rec || redirectUri !== rec.origin + CONNECT_CALLBACK_PATH) return fail;
    const nonce = checkProof(body['proof'], {
      issuer: this.issuer,
      origin: rec.origin,
      key: rec.key,
      codeHash: digest(code),
    });
    if (!nonce || !(await spendNonce(nonce))) return fail;
    const row = await this.codes.findOne({
      where: { codeHash: codeHash(code) },
    });
    if (
      !row ||
      row.clientId !== TUNER_DAEMON_OAUTH_CLIENT_ID ||
      row.redirectUri !== redirectUri
    )
      return fail;
    if (row.usedAt) return fail;
    const claimed = await this.codes
      .createQueryBuilder()
      .update()
      .set({ usedAt: new Date() })
      .where('id = :id AND "usedAt" IS NULL', { id: row.id })
      .execute();
    if (!claimed.affected) return fail;
    if (
      row.expiresAt.getTime() < Date.now() ||
      !VERIFIER_PATTERN.test(verifier) ||
      !safeEqual(
        createHash('sha256').update(verifier).digest('base64url'),
        row.codeChallenge
      )
    )
      return fail;
    const result = await this.installationResult(rec.serverId);
    return result ? { ok: true, body: result } : fail;
  }

  async issueAuthorizationCode(input: {
    userId: string;
    clientId: string;
    redirectUri: string;
    codeChallenge: string;
    serverId?: string;
    state?: string;
    approvedInstallation?: TunerInstallation;
    /** Tuner pairing approval (install mode). */
    install?: { params: AuthorizeParams; owner: string; listed: boolean };
  }): Promise<{ code: string; interactive?: string }> {
    if (input.install && input.clientId === TUNER_DAEMON_OAUTH_CLIENT_ID)
      return this.issueInstallCode({ ...input, install: input.install });
    const registered = await this.registration(
      input.clientId,
      input.redirectUri
    );
    const check = this.validateAuthorizeRequest(
      {
        response_type: 'code',
        client_id: input.clientId,
        server_id: input.serverId,
        state: input.state,
        redirect_uri: input.redirectUri,
        code_challenge: input.codeChallenge,
        code_challenge_method: 'S256',
      },
      registered
    );
    if (
      !check.valid ||
      (check.installation &&
        (!input.approvedInstallation ||
          installationBinding(input.approvedInstallation) !==
            installationBinding(check.installation)))
    )
      throw new Error('Invalid authorization request');
    await this.fence.assertActiveAccount(input.userId);
    const code = randomBytes(32).toString('base64url');
    await this.codes.save(
      this.codes.create({
        codeHash: codeHash(code, check.installation),
        clientId: input.clientId,
        redirectUri: input.redirectUri,
        codeChallenge: input.codeChallenge,
        userId: input.userId,
        familyId: randomUUID(),
        expiresAt: new Date(Date.now() + AUTHORIZATION_CODE_TTL_MS),
        usedAt: null,
      })
    );
    // Housekeeping: spent or expired codes serve no purpose after an hour.
    await this.codes.delete({
      expiresAt: LessThan(new Date(Date.now() - 3_600_000)),
    });
    if (registered)
      return {
        code,
        interactive: await pendingConsent(
          code,
          registered,
          input.userId,
          this.issuer
        ),
      };
    return { code };
  }

  async token(
    body: Record<string, unknown>
  ): Promise<{ ok: true; body: OAuthTokenBody } | OAuthFailure> {
    if (!this.signingKey)
      return { ok: false, error: 'temporarily_unavailable' };
    const grantType = text(body['grant_type']);
    if (!grantType) return { ok: false, error: 'invalid_request' };
    if (
      grantType !== 'authorization_code' &&
      grantType !== 'refresh_token' &&
      grantType !== GRANT_DEVICE_CODE &&
      grantType !== GRANT_PAIRING &&
      grantType !== GRANT_JELLYFIN_ASSERTION &&
      grantType !== GRANT_VAULT_KEY
    ) {
      return { ok: false, error: 'unsupported_grant_type' };
    }
    const clientId = text(body['client_id']);
    if (!clientId) return { ok: false, error: 'invalid_request' };
    if (
      clientId === TUNER_DAEMON_OAUTH_CLIENT_ID ||
      this.identityRedirects.has(clientId)
    ) {
      if (
        grantType === GRANT_DEVICE_CODE &&
        clientId === TUNER_DAEMON_OAUTH_CLIENT_ID
      )
        return this.exchangeDeviceCode(body);
      return grantType === 'authorization_code'
        ? this.exchangeCode(body)
        : { ok: false, error: 'unsupported_grant_type' };
    }
    if (clientId !== STATOCYST_CLIENT_ID && clientId !== SANCTUARY_CLIENT_ID) {
      return { ok: false, error: 'invalid_client' };
    }
    if (
      clientId === SANCTUARY_CLIENT_ID &&
      grantType !== 'authorization_code' &&
      grantType !== 'refresh_token'
    ) {
      return { ok: false, error: 'unsupported_grant_type' };
    }
    switch (grantType) {
      case 'authorization_code':
        return this.exchangeCode(body);
      case 'refresh_token':
        return this.rotateRefreshToken(body);
      case GRANT_DEVICE_CODE:
        return this.exchangeDeviceCode(body);
      case GRANT_JELLYFIN_ASSERTION:
        return this.jellyfinAssertionGrant(body);
      case GRANT_VAULT_KEY:
        return this.vaultKeyGrant(body);
      default:
        return this.pairingGrant(body);
    }
  }

  /** RFC 8628 section 3.1/3.2: start a device authorization. */
  async createDeviceCode(input: {
    client_id?: unknown;
    client_name?: unknown;
    install?: unknown;
    origin?: unknown;
    public_key?: unknown;
    proof?: unknown;
    listed?: unknown;
  }): Promise<
    | {
        ok: true;
        body: {
          device_code: string;
          user_code: string;
          verification_uri: string;
          verification_uri_complete: string;
          expires_in: number;
          interval: number;
        };
      }
    | OAuthFailure
  > {
    const clientId = text(input.client_id);
    if (!clientId) return { ok: false, error: 'invalid_request' };
    const install =
      clientId === TUNER_DAEMON_OAUTH_CLIENT_ID && input.install === '1';
    if (clientId !== STATOCYST_CLIENT_ID && !install) {
      return { ok: false, error: 'invalid_client' };
    }
    let pairing: PairingRequest | undefined;
    if (install) {
      const origin = cleanOrigin(input.origin);
      const key = cleanKey(input.public_key);
      if (origin === null || !key)
        return { ok: false, error: 'invalid_request' };
      if (!enabled()) return { ok: false, error: 'temporarily_unavailable' };
      const nonce = checkProof(input.proof, {
        issuer: this.issuer,
        origin,
        key,
      });
      try {
        if (!nonce || !(await spendNonce(nonce)))
          return { ok: false, error: 'invalid_request' };
      } catch {
        return { ok: false, error: 'temporarily_unavailable' };
      }
      pairing = newRequest({
        name: input.client_name,
        origin,
        key,
        listed: input.listed,
      });
    }
    const deviceCode = randomBytes(32).toString('base64url');
    let userCode = '';
    for (let attempt = 0; attempt < 5; attempt++) {
      userCode = newUserCode();
      const clash = await this.deviceCodes.findOne({
        where: { userCodeHash: sha256Hex(normalizeUserCode(userCode) ?? '') },
      });
      if (!clash) break;
    }
    await this.deviceCodes.save(
      this.deviceCodes.create({
        deviceCodeHash: sha256Hex(deviceCode),
        userCodeHash: sha256Hex(normalizeUserCode(userCode) as string),
        clientId,
        clientName: pairing ? pairing.name : cleanClientName(input.client_name),
        status: 'pending',
        userId: null,
        expiresAt: new Date(Date.now() + DEVICE_CODE_TTL_S * 1000),
        lastPolledAt: null,
        consumedAt: null,
      })
    );
    await this.deviceCodes.delete({
      expiresAt: LessThan(new Date(Date.now() - 3_600_000)),
    });
    if (pairing) {
      try {
        await saveRequest(
          'device',
          sha256Hex(deviceCode),
          pairing,
          false,
          DEVICE_CODE_TTL_S + 60
        );
      } catch {
        return { ok: false, error: 'temporarily_unavailable' };
      }
    }
    const verificationUri = `${this.issuer}/api/oauth/device`;
    return {
      ok: true,
      body: {
        device_code: deviceCode,
        user_code: userCode,
        verification_uri: verificationUri,
        verification_uri_complete: `${verificationUri}?user_code=${userCode}`,
        expires_in: DEVICE_CODE_TTL_S,
        interval: DEVICE_POLL_INTERVAL_S,
      },
    };
  }

  /** What the confirm page shows. Unknown, expired and decided codes look alike. */
  async lookupDeviceCode(input: { user_code?: unknown }): Promise<{
    found: boolean;
    clientId?: string;
    clientName?: string;
    pairing?: { origin: string; fingerprint: string; listed: boolean };
  }> {
    const code = normalizeUserCode(input.user_code);
    if (!code) return { found: false };
    const row = await this.deviceCodes.findOne({
      where: { userCodeHash: sha256Hex(code) },
    });
    if (
      !row ||
      row.status !== 'pending' ||
      row.expiresAt.getTime() < Date.now()
    ) {
      return { found: false };
    }
    if (row.clientId === TUNER_DAEMON_OAUTH_CLIENT_ID) {
      const pairing = await loadRequest('device', row.deviceCodeHash);
      if (!pairing) return { found: false };
      return {
        found: true,
        clientId: row.clientId,
        clientName: row.clientName,
        pairing: {
          origin: pairing.origin,
          fingerprint: pairing.fingerprint,
          listed: pairing.listed,
        },
      };
    }
    return { found: true, clientId: row.clientId, clientName: row.clientName };
  }

  /** Approve or deny a pending device request on behalf of a signed-in user. */
  async decideDeviceCode(input: {
    user_code?: unknown;
    userId?: unknown;
    approve?: unknown;
    /** Tuner pairing only: the approver's display name and Listed choice. */
    owner?: unknown;
    listed?: unknown;
  }): Promise<{ ok: boolean; error?: string }> {
    const code = normalizeUserCode(input.user_code);
    const userId = text(input.userId);
    if (!code || !userId) return { ok: false };
    const row = await this.deviceCodes.findOne({
      where: { userCodeHash: sha256Hex(code) },
    });
    if (
      !row ||
      row.status !== 'pending' ||
      row.expiresAt.getTime() < Date.now()
    ) {
      return { ok: false };
    }
    if (input.approve === true && !(await this.activeUser(userId))) {
      return { ok: false };
    }
    if (
      input.approve === true &&
      row.clientId === TUNER_DAEMON_OAUTH_CLIENT_ID
    ) {
      const failed = await this.approvePairing(row, userId, input);
      if (failed) return failed;
    }
    const decided = await this.deviceCodes
      .createQueryBuilder()
      .update()
      .set(
        input.approve === true
          ? { status: 'approved', userId }
          : { status: 'denied', userId }
      )
      .where('id = :id AND "status" = :pending', {
        id: row.id,
        pending: 'pending',
      })
      .execute();
    return { ok: !!decided.affected };
  }

  /** Creates the installation for an approved device pairing; null on success. */
  private async approvePairing(
    row: OAuthDeviceCodeEntity,
    userId: string,
    input: { owner?: unknown; listed?: unknown }
  ): Promise<{ ok: false; error: string } | null> {
    const owner = text(input.owner);
    let pairing: PairingRequest | null;
    try {
      pairing = await loadRequest('device', row.deviceCodeHash);
      await this.fence.assertActiveAccount(userId);
      if (!pairing || !owner) return { ok: false, error: 'invalid_request' };
      const paired = await registerPaired(
        this.issuer,
        userId,
        owner,
        pairing,
        !!pairing.origin && flag(input.listed)
      );
      await saveRequest(
        'device',
        row.deviceCodeHash,
        { ...pairing, serverId: paired.serverId },
        false,
        DEVICE_CODE_TTL_S + 60
      );
      return null;
    } catch (error) {
      return {
        ok: false,
        error: pairingFailure(error).toLowerCase(),
      };
    }
  }

  private async exchangeDeviceCode(
    body: Record<string, unknown>
  ): Promise<
    | { ok: true; body: OAuthDeviceTokenResponse | OAuthInstallationResponse }
    | OAuthFailure
  > {
    const deviceCode = text(body['device_code']);
    if (!deviceCode) return { ok: false, error: 'invalid_request' };
    const row = await this.deviceCodes.findOne({
      where: { deviceCodeHash: sha256Hex(deviceCode) },
    });
    // A pairing code only answers tuner-daemon, and a Statocyst code never does.
    const tuner = row?.clientId === TUNER_DAEMON_OAUTH_CLIENT_ID;
    if (
      !row ||
      (row.clientId !== STATOCYST_CLIENT_ID && !tuner) ||
      tuner !== (body['client_id'] === TUNER_DAEMON_OAUTH_CLIENT_ID) ||
      row.consumedAt
    ) {
      return { ok: false, error: 'invalid_grant' };
    }
    if (row.expiresAt.getTime() < Date.now()) {
      return { ok: false, error: 'expired_token' };
    }
    let pairing: (PairingRequest & { serverId?: string }) | null = null;
    if (tuner) {
      // Every poll carries a fresh proof bound to this device code.
      pairing = await loadRequest('device', row.deviceCodeHash);
      const nonce =
        pairing &&
        checkProof(body['proof'], {
          issuer: this.issuer,
          origin: pairing.origin,
          key: pairing.key,
          codeHash: digest(deviceCode),
        });
      if (!pairing || !nonce || !(await spendNonce(nonce)))
        return { ok: false, error: 'invalid_grant' };
    }
    const now = Date.now();
    const tooFast =
      !!row.lastPolledAt &&
      now - row.lastPolledAt.getTime() < DEVICE_POLL_INTERVAL_S * 1000;
    await this.deviceCodes
      .createQueryBuilder()
      .update()
      .set({ lastPolledAt: new Date(now) })
      .where('id = :id', { id: row.id })
      .execute();
    if (tooFast) return { ok: false, error: 'slow_down' };
    if (row.status === 'pending') {
      return { ok: false, error: 'authorization_pending' };
    }
    // A decision is delivered once; claim it atomically before answering.
    const claimed = await this.deviceCodes
      .createQueryBuilder()
      .update()
      .set({ consumedAt: new Date() })
      .where('id = :id AND "consumedAt" IS NULL', { id: row.id })
      .execute();
    if (!claimed.affected) return { ok: false, error: 'invalid_grant' };
    if (row.status === 'denied') return { ok: false, error: 'access_denied' };
    const user = row.userId ? await this.activeUser(row.userId) : null;
    if (!user) return { ok: false, error: 'invalid_grant' };
    if (tuner) {
      const result = pairing?.serverId
        ? await this.installationResult(pairing.serverId)
        : null;
      return result
        ? { ok: true, body: result }
        : { ok: false, error: 'invalid_grant' };
    }
    return {
      ok: true,
      body: {
        access_token: this.signAccessToken(user),
        token_type: 'Bearer',
        expires_in: ACCESS_TOKEN_TTL_S,
        scope: STATOCYST_SCOPE,
      },
    };
  }

  /**
   * Mints a short-lived assertion that binds a connector to this user and to
   * one TLS session (RFC 9266 exporter value). Needs the refresh token, which
   * the relay never sees, and rotates it exactly like the refresh grant.
   */
  private async pairingGrant(
    body: Record<string, unknown>
  ): Promise<{ ok: true; body: OAuthPairingResponse } | OAuthFailure> {
    const connectorId = text(body['connector_id']);
    const binding = text(body['channel_binding']);
    if (
      !text(body['refresh_token']) ||
      !connectorId ||
      connectorId.length > CONNECTOR_ID_MAX ||
      !binding ||
      !/^[A-Za-z0-9_-]+$/.test(binding) ||
      Buffer.from(binding, 'base64url').length !== 32 ||
      Buffer.from(binding, 'base64url').toString('base64url') !== binding
    ) {
      return { ok: false, error: 'invalid_request' };
    }
    const rotated = await this.rotateCore(body);
    if (!rotated.ok) return rotated as OAuthFailure;
    const { user, refreshToken } = rotated.context;
    return {
      ok: true,
      body: {
        pairing_assertion: this.signJwt(
          { alg: 'EdDSA', typ: PAIRING_ASSERTION_TYP, kid: this.key.kid },
          {
            iss: this.issuer,
            aud: PAIRING_AUDIENCE,
            sub: user.id,
            connector_id: connectorId,
            cnf: { 'tls-exporter': binding },
            ...this.timestamps(PAIRING_ASSERTION_TTL_S),
            jti: randomUUID(),
          }
        ),
        refresh_token: refreshToken,
      },
    };
  }

  /**
   * Mints a 60 s assertion for one Jellyfin server (`sid`, the 32 hex
   * characters of its ServerId). Needs the refresh token, which the relay never
   * sees, and rotates it exactly like the refresh grant.
   */
  private async jellyfinAssertionGrant(
    body: Record<string, unknown>
  ): Promise<
    { ok: true; body: OAuthJellyfinAssertionResponse } | OAuthFailure
  > {
    const serverId = text(body['server_id']);
    if (
      !text(body['refresh_token']) ||
      !serverId ||
      !JELLYFIN_SERVER_ID_PATTERN.test(serverId)
    ) {
      return { ok: false, error: 'invalid_request' };
    }
    const rotated = await this.rotateCore(body);
    if (!rotated.ok) return rotated as OAuthFailure;
    const { user, refreshToken } = rotated.context;
    return {
      ok: true,
      body: {
        jellyfin_assertion: this.signJwt(
          { alg: 'EdDSA', typ: JELLYFIN_ASSERTION_TYP, kid: this.key.kid },
          {
            iss: this.issuer,
            sub: user.id,
            aud: `jellyfin:${serverId}`,
            ...(({ iat, exp }) => ({ iat, nbf: iat, exp }))(
              this.timestamps(JELLYFIN_ASSERTION_TTL_S)
            ),
            jti: randomUUID(),
          }
        ),
        refresh_token: refreshToken,
      },
    };
  }

  /**
   * Returns the account's vault key, derived (never stored) from
   * OT_STATOCYST_VAULT_SECRET. The secret is checked before the refresh token
   * is rotated, so a missing secret never burns the caller's token.
   */
  private async vaultKeyGrant(
    body: Record<string, unknown>
  ): Promise<{ ok: true; body: OAuthVaultKeyResponse } | OAuthFailure> {
    if (!text(body['refresh_token'])) {
      return { ok: false, error: 'invalid_request' };
    }
    const secret =
      this.config.get<string>('OT_STATOCYST_VAULT_SECRET') ??
      process.env['OT_STATOCYST_VAULT_SECRET'];
    if (!secret || Buffer.byteLength(secret) < VAULT_SECRET_MIN_BYTES) {
      return { ok: false, error: 'temporarily_unavailable' };
    }
    const rotated = await this.rotateCore(body);
    if (!rotated.ok) return rotated as OAuthFailure;
    const { user, refreshToken } = rotated.context;
    const vaultKey = Buffer.from(
      hkdfSync(
        'sha256',
        secret,
        'statocyst-vault',
        `${VAULT_KEY_ID}:${user.id}`,
        32
      )
    ).toString('base64url');
    return {
      ok: true,
      body: {
        vault_key: vaultKey,
        vault_key_id: VAULT_KEY_ID,
        refresh_token: refreshToken,
      },
    };
  }

  private async exchangeCode(body: Record<string, unknown>): Promise<
    | {
        ok: true;
        body:
          | OAuthTokenResponse
          | OAuthDeviceTokenResponse
          | OAuthInstallationResponse;
      }
    | OAuthFailure
  > {
    if (
      body['client_id'] === TUNER_DAEMON_OAUTH_CLIENT_ID &&
      typeof body['redirect_uri'] === 'string' &&
      body['redirect_uri'].endsWith(CONNECT_CALLBACK_PATH)
    )
      return this.exchangeInstallCode(body);
    const code = text(body['code']);
    const redirectUri = text(body['redirect_uri']);
    const verifier = text(body['code_verifier']);
    if (!code || !redirectUri || !verifier) {
      return { ok: false, error: 'invalid_request' };
    }
    const registered = await this.registration(
      text(body['client_id']),
      redirectUri
    );
    const installation =
      registered ??
      (body['client_id'] === TUNER_DAEMON_OAUTH_CLIENT_ID
        ? this.tuners.get(redirectUri)
        : undefined);
    if (body['client_id'] === TUNER_DAEMON_OAUTH_CLIENT_ID && !installation)
      return { ok: false, error: 'invalid_grant' };
    const row = await this.codes.findOne({
      where: { codeHash: codeHash(code, installation) },
    });
    // Reject a mismatched client or unregistered callback before spending the code.
    if (
      !row ||
      row.clientId !== body['client_id'] ||
      (!registered && !this.redirectsFor(row.clientId)?.has(redirectUri))
    ) {
      return { ok: false, error: 'invalid_grant' };
    }
    if (row.usedAt) {
      // A replayed code: assume it leaked and kill whatever it already minted.
      await this.revokeFamily(row.familyId);
      return { ok: false, error: 'invalid_grant' };
    }
    // Claim atomically; losing the race is the same as replay.
    const claimed = await this.codes
      .createQueryBuilder()
      .update()
      .set({ usedAt: new Date() })
      .where('id = :id AND "usedAt" IS NULL', { id: row.id })
      .execute();
    if (!claimed.affected) {
      await this.revokeFamily(row.familyId);
      return { ok: false, error: 'invalid_grant' };
    }
    if (
      row.expiresAt.getTime() < Date.now() ||
      row.redirectUri !== redirectUri
    ) {
      return { ok: false, error: 'invalid_grant' };
    }
    if (!VERIFIER_PATTERN.test(verifier)) {
      return { ok: false, error: 'invalid_grant' };
    }
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    if (!safeEqual(challenge, row.codeChallenge)) {
      return { ok: false, error: 'invalid_grant' };
    }
    const user = await this.activeUser(row.userId);
    if (!user) return { ok: false, error: 'invalid_grant' };
    if (registered || this.identityRedirects.has(row.clientId)) {
      const generation = registered
        ? await activate(code, registered, user.id)
        : undefined;
      if (registered && !generation)
        return { ok: false, error: 'invalid_grant' };
      return {
        ok: true,
        body: {
          access_token: this.signAccessToken(
            user,
            row.clientId,
            undefined,
            installation,
            generation
          ),
          token_type: 'Bearer',
          expires_in: ACCESS_TOKEN_TTL_S,
          scope: row.clientId,
        },
      };
    }
    const refresh = await this.mintRefreshToken(
      row.userId,
      row.familyId,
      row.clientId
    );
    return {
      ok: true,
      body: this.tokenResponse(user, refresh, row.clientId, row.familyId),
    };
  }

  private async rotateRefreshToken(
    body: Record<string, unknown>
  ): Promise<{ ok: true; body: OAuthTokenResponse } | OAuthFailure> {
    const rotated = await this.rotateCore(body);
    if (!rotated.ok) return rotated as OAuthFailure;
    return {
      ok: true,
      body: this.tokenResponse(
        rotated.context.user,
        rotated.context.refreshToken,
        rotated.context.clientId,
        rotated.context.familyId
      ),
    };
  }

  /** Validates and rotates a refresh token, with reuse detection. */
  private async rotateCore(body: Record<string, unknown>): Promise<
    | {
        ok: true;
        context: {
          user: UserEntity;
          refreshToken: string;
          clientId: string;
          familyId: string;
        };
      }
    | OAuthFailure
  > {
    const presented = text(body['refresh_token']);
    if (!presented) return { ok: false, error: 'invalid_request' };
    const row = await this.refreshTokens.findOne({
      where: { tokenHash: sha256Hex(presented) },
    });
    if (!row || row.clientId !== body['client_id'] || row.revokedAt) {
      return { ok: false, error: 'invalid_grant' };
    }
    if (row.rotatedAt) {
      this.logger.warn(`Refresh token reuse detected: family=${row.familyId}`);
      await this.revokeFamily(row.familyId);
      return { ok: false, error: 'invalid_grant' };
    }
    if (row.expiresAt.getTime() < Date.now()) {
      return { ok: false, error: 'invalid_grant' };
    }
    const rotated = await this.refreshTokens
      .createQueryBuilder()
      .update()
      .set({ rotatedAt: new Date() })
      .where('id = :id AND "rotatedAt" IS NULL AND "revokedAt" IS NULL', {
        id: row.id,
      })
      .execute();
    if (!rotated.affected) {
      await this.revokeFamily(row.familyId);
      return { ok: false, error: 'invalid_grant' };
    }
    const user = await this.activeUser(row.userId);
    if (!user) {
      await this.revokeFamily(row.familyId);
      return { ok: false, error: 'invalid_grant' };
    }
    const refresh = await this.mintRefreshToken(
      row.userId,
      row.familyId,
      row.clientId
    );
    // Revocation can commit after the rotation claim but before the new
    // token is inserted. Never hand that successor to a signed-out device.
    const parent = await this.refreshTokens.findOne({ where: { id: row.id } });
    if (!parent || parent.revokedAt) {
      await this.revokeFamily(row.familyId);
      return { ok: false, error: 'invalid_grant' };
    }
    return {
      ok: true,
      context: {
        user,
        refreshToken: refresh,
        clientId: row.clientId,
        familyId: row.familyId,
      },
    };
  }

  /** Always succeeds from the caller's view; revoking a refresh token kills its family. */
  async revoke(input: { token?: unknown; client_id?: unknown }): Promise<void> {
    const token = text(input.token);
    if (
      !token ||
      (input.client_id !== STATOCYST_CLIENT_ID &&
        input.client_id !== SANCTUARY_CLIENT_ID)
    )
      return;
    const row = await this.refreshTokens.findOne({
      where: { tokenHash: sha256Hex(token) },
    });
    if (row && row.clientId === input.client_id)
      await this.revokeFamily(row.familyId);
  }

  private async revokeFamily(familyId: string): Promise<void> {
    await this.refreshTokens
      .createQueryBuilder()
      .update()
      .set({ revokedAt: new Date() })
      .where('"familyId" = :familyId AND "revokedAt" IS NULL', { familyId })
      .execute();
  }

  private async activeUser(userId: string): Promise<UserEntity | null> {
    try {
      await this.fence.assertActiveAccount(userId);
    } catch {
      return null;
    }
    return this.users.findOne({ where: { id: userId } });
  }

  private async mintRefreshToken(
    userId: string,
    familyId: string,
    clientId: string
  ): Promise<string> {
    const token = randomBytes(48).toString('base64url');
    await this.refreshTokens.save(
      this.refreshTokens.create({
        tokenHash: sha256Hex(token),
        familyId,
        clientId,
        userId,
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
        rotatedAt: null,
        revokedAt: null,
      })
    );
    return token;
  }

  private tokenResponse(
    user: UserEntity,
    refreshToken: string,
    clientId: string,
    familyId: string
  ): OAuthTokenResponse {
    return {
      access_token: this.signAccessToken(user, clientId, familyId),
      token_type: 'Bearer',
      expires_in: ACCESS_TOKEN_TTL_S,
      refresh_token: refreshToken,
      scope: clientId,
    };
  }

  private timestamps(ttlSeconds: number) {
    const iat = Math.floor(Date.now() / 1000);
    return { iat, exp: iat + ttlSeconds };
  }

  private signJwt(
    header: Record<string, unknown>,
    claims: Record<string, unknown>
  ): string {
    const encode = (value: unknown) =>
      Buffer.from(JSON.stringify(value)).toString('base64url');
    const signingInput = `${encode(header)}.${encode(claims)}`;
    const signature = sign(
      null,
      Buffer.from(signingInput),
      this.key.privateKey
    );
    return `${signingInput}.${signature.toString('base64url')}`;
  }

  private signAccessToken(
    user: UserEntity,
    clientId: string = STATOCYST_CLIENT_ID,
    familyId?: string,
    installation?: TunerInstallation,
    generation?: string
  ): string {
    const claims: Record<string, unknown> = {
      iss: this.issuer,
      aud: clientId,
      sub: user.id,
      ...this.timestamps(ACCESS_TOKEN_TTL_S),
      jti: randomUUID(),
      client_id: clientId,
    };
    if (clientId === TUNER_DAEMON_OAUTH_CLIENT_ID) {
      if (!installation) throw new Error('Missing Tuner installation');
      claims['server_id'] = installation.serverId;
      claims['consent'] = true;
      if (generation) claims['sync_generation'] = generation;
    }
    if (clientId === STATOCYST_CLIENT_ID && familyId) claims['sid'] = familyId;
    if (clientId === STATOCYST_CLIENT_ID && user.email && user.emailVerifiedAt)
      claims['email'] = user.email;
    return this.signJwt(
      { alg: 'EdDSA', typ: 'JWT', kid: this.key.kid },
      claims
    );
  }
}

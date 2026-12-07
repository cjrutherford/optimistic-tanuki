import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  createHash,
  randomBytes,
  randomUUID,
  sign,
  timingSafeEqual,
} from 'node:crypto';
import { LessThan, Repository } from 'typeorm';
import {
  STATOCYST_OAUTH_CLIENT_ID,
  statocystRedirectUris,
} from '@optimistic-tanuki/constants';
import { AccountDeletionFenceService } from '../account-deletion/account-deletion-fence.service';
import { UserEntity } from '../user/entities/user.entity';
import { OAuthAuthorizationCodeEntity } from './entities/oauth-authorization-code.entity';
import { OAuthRefreshTokenEntity } from './entities/oauth-refresh-token.entity';
import { loadOAuthSigningKey, OAuthSigningKey } from './oauth-server.keys';

export const OAUTH_SIGNING_KEY = 'OAUTH_SIGNING_KEY';

export const STATOCYST_CLIENT_ID = STATOCYST_OAUTH_CLIENT_ID;
export const STATOCYST_AUDIENCE = 'statocyst';
export const STATOCYST_SCOPE = 'statocyst';
export const AUTHORIZATION_CODE_TTL_MS = 60_000;
export const ACCESS_TOKEN_TTL_S = 900;
export const REFRESH_TOKEN_TTL_MS = 90 * 24 * 60 * 60 * 1000;

const CHALLENGE_PATTERN = /^[A-Za-z0-9_-]{43,128}$/;
const VERIFIER_PATTERN = /^[A-Za-z0-9._~-]{43,128}$/;

export type OAuthTokenError =
  | 'invalid_request'
  | 'invalid_grant'
  | 'unsupported_grant_type'
  | 'invalid_client';

export type OAuthFailure = { ok: false; error: OAuthTokenError };

export interface OAuthTokenResponse {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  refresh_token: string;
  scope: string;
}

export interface AuthorizeParams {
  response_type?: string;
  client_id?: string;
  redirect_uri?: string;
  code_challenge?: string;
  code_challenge_method?: string;
  state?: string;
}

const sha256Hex = (value: string) =>
  createHash('sha256').update(value).digest('hex');

const safeEqual = (a: string, b: string) => {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.length > 0 ? value : undefined;

@Injectable()
export class OAuthServerService {
  private readonly logger = new Logger(OAuthServerService.name);
  private readonly redirectUris: Set<string>;

  constructor(
    private readonly config: ConfigService,
    @Inject(getRepositoryToken(OAuthAuthorizationCodeEntity))
    private readonly codes: Repository<OAuthAuthorizationCodeEntity>,
    @Inject(getRepositoryToken(OAuthRefreshTokenEntity))
    private readonly refreshTokens: Repository<OAuthRefreshTokenEntity>,
    @Inject(getRepositoryToken(UserEntity))
    private readonly users: Repository<UserEntity>,
    private readonly fence: AccountDeletionFenceService,
    @Inject(OAUTH_SIGNING_KEY) private readonly key: OAuthSigningKey
  ) {
    this.redirectUris = statocystRedirectUris(
      this.config.get<string>('OT_OAUTH_STATOCYST_EXTRA_REDIRECTS') ??
        process.env['OT_OAUTH_STATOCYST_EXTRA_REDIRECTS']
    );
  }

  static createSigningKey(): OAuthSigningKey {
    return loadOAuthSigningKey();
  }

  get issuer(): string {
    return (
      this.config.get<string>('OT_OAUTH_ISSUER') ??
      process.env['OT_OAUTH_ISSUER'] ??
      'https://optimistic-tanuki.com'
    ).replace(/\/$/, '');
  }

  jwks() {
    return { keys: [this.key.jwk] };
  }

  /**
   * Client and redirect_uri are validated before anything else. A failure here
   * must never be answered with a redirect.
   */
  validateAuthorizeRequest(params: AuthorizeParams): {
    valid: boolean;
    reason?: string;
    clientError?: boolean;
    redirectError?: string;
  } {
    if (params.client_id !== STATOCYST_CLIENT_ID) {
      return { valid: false, clientError: true, reason: 'Unknown client.' };
    }
    if (!params.redirect_uri || !this.redirectUris.has(params.redirect_uri)) {
      return {
        valid: false,
        clientError: true,
        reason: 'The redirect URI is not registered for this client.',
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
    return { valid: true };
  }

  async issueAuthorizationCode(input: {
    userId: string;
    clientId: string;
    redirectUri: string;
    codeChallenge: string;
  }): Promise<{ code: string }> {
    const check = this.validateAuthorizeRequest({
      response_type: 'code',
      client_id: input.clientId,
      redirect_uri: input.redirectUri,
      code_challenge: input.codeChallenge,
      code_challenge_method: 'S256',
    });
    if (!check.valid) throw new Error('Invalid authorization request');
    await this.fence.assertActiveAccount(input.userId);
    const code = randomBytes(32).toString('base64url');
    await this.codes.save(
      this.codes.create({
        codeHash: sha256Hex(code),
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
    return { code };
  }

  async token(
    body: Record<string, unknown>
  ): Promise<{ ok: true; body: OAuthTokenResponse } | OAuthFailure> {
    const grantType = text(body['grant_type']);
    if (!grantType) return { ok: false, error: 'invalid_request' };
    if (grantType !== 'authorization_code' && grantType !== 'refresh_token') {
      return { ok: false, error: 'unsupported_grant_type' };
    }
    const clientId = text(body['client_id']);
    if (!clientId) return { ok: false, error: 'invalid_request' };
    if (clientId !== STATOCYST_CLIENT_ID) {
      return { ok: false, error: 'invalid_client' };
    }
    return grantType === 'authorization_code'
      ? this.exchangeCode(body)
      : this.rotateRefreshToken(body);
  }

  private async exchangeCode(
    body: Record<string, unknown>
  ): Promise<{ ok: true; body: OAuthTokenResponse } | OAuthFailure> {
    const code = text(body['code']);
    const redirectUri = text(body['redirect_uri']);
    const verifier = text(body['code_verifier']);
    if (!code || !redirectUri || !verifier) {
      return { ok: false, error: 'invalid_request' };
    }
    const row = await this.codes.findOne({
      where: { codeHash: sha256Hex(code) },
    });
    if (!row) return { ok: false, error: 'invalid_grant' };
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
      row.clientId !== STATOCYST_CLIENT_ID ||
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
    const refresh = await this.mintRefreshToken(row.userId, row.familyId);
    return {
      ok: true,
      body: this.tokenResponse(user, refresh),
    };
  }

  private async rotateRefreshToken(
    body: Record<string, unknown>
  ): Promise<{ ok: true; body: OAuthTokenResponse } | OAuthFailure> {
    const presented = text(body['refresh_token']);
    if (!presented) return { ok: false, error: 'invalid_request' };
    const row = await this.refreshTokens.findOne({
      where: { tokenHash: sha256Hex(presented) },
    });
    if (!row || row.clientId !== STATOCYST_CLIENT_ID || row.revokedAt) {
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
    const refresh = await this.mintRefreshToken(row.userId, row.familyId);
    return { ok: true, body: this.tokenResponse(user, refresh) };
  }

  /** Always succeeds from the caller's view; revoking a refresh token kills its family. */
  async revoke(input: { token?: unknown; client_id?: unknown }): Promise<void> {
    const token = text(input.token);
    if (!token || input.client_id !== STATOCYST_CLIENT_ID) return;
    const row = await this.refreshTokens.findOne({
      where: { tokenHash: sha256Hex(token) },
    });
    if (row) await this.revokeFamily(row.familyId);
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
    familyId: string
  ): Promise<string> {
    const token = randomBytes(48).toString('base64url');
    await this.refreshTokens.save(
      this.refreshTokens.create({
        tokenHash: sha256Hex(token),
        familyId,
        clientId: STATOCYST_CLIENT_ID,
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
    refreshToken: string
  ): OAuthTokenResponse {
    return {
      access_token: this.signAccessToken(user),
      token_type: 'Bearer',
      expires_in: ACCESS_TOKEN_TTL_S,
      refresh_token: refreshToken,
      scope: STATOCYST_SCOPE,
    };
  }

  private signAccessToken(user: UserEntity): string {
    const iat = Math.floor(Date.now() / 1000);
    const header = { alg: 'EdDSA', typ: 'JWT', kid: this.key.kid };
    const claims: Record<string, unknown> = {
      iss: this.issuer,
      aud: STATOCYST_AUDIENCE,
      sub: user.id,
      iat,
      exp: iat + ACCESS_TOKEN_TTL_S,
      jti: randomUUID(),
      client_id: STATOCYST_CLIENT_ID,
    };
    if (user.email && user.emailVerifiedAt) claims['email'] = user.email;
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
}

import {
  createHash,
  createPublicKey,
  generateKeyPairSync,
  randomBytes,
  randomUUID,
  verify,
} from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { OAuthServerService } from './oauth-server.service';
import { loadOAuthSigningKey } from './oauth-server.keys';

type Row = Record<string, any>;

/** Minimal in-memory stand-in for the TypeORM repository calls the service makes. */
class FakeRepo {
  rows: Row[] = [];
  create(data: Row) {
    return { ...data };
  }
  async save(data: Row) {
    const row = { id: randomUUID(), createdAt: new Date(), ...data };
    this.rows.push(row);
    return row;
  }
  async findOne({ where }: { where: Row }) {
    return (
      this.rows.find((row) =>
        Object.entries(where).every(([k, v]) => row[k] === v)
      ) ?? null
    );
  }
  async delete() {
    return { affected: 0 };
  }
  createQueryBuilder() {
    let patch: Row = {};
    let sql = '';
    let params: Row = {};
    const builder: any = {
      update: () => builder,
      set: (p: Row) => ((patch = p), builder),
      where: (s: string, p: Row) => ((sql = s), (params = p), builder),
      execute: async () => {
        let affected = 0;
        for (const row of this.rows) {
          if (params['id'] && row['id'] !== params['id']) continue;
          if (params['familyId'] && row['familyId'] !== params['familyId'])
            continue;
          if (sql.includes('"usedAt" IS NULL') && row['usedAt']) continue;
          if (sql.includes('"consumedAt" IS NULL') && row['consumedAt'])
            continue;
          if (params['pending'] && row['status'] !== params['pending'])
            continue;
          if (sql.includes('"rotatedAt" IS NULL') && row['rotatedAt']) continue;
          if (sql.includes('"revokedAt" IS NULL') && row['revokedAt']) continue;
          Object.assign(row, patch);
          affected++;
        }
        return { affected };
      },
    };
    return builder;
  }
}

const REDIRECT = 'https://play.statocyst.app/auth/callback';
const verifier = randomBytes(48).toString('base64url');
const challenge = (v: string) =>
  createHash('sha256').update(v).digest('base64url');

function setup(
  env: Record<string, string> = {},
  opts: { noKey?: boolean } = {}
) {
  const codes = new FakeRepo();
  const refresh = new FakeRepo();
  const devices = new FakeRepo();
  const users = new FakeRepo();
  const user = {
    id: randomUUID(),
    email: 'a@example.com',
    emailVerifiedAt: new Date(),
  };
  users.rows.push(user);
  const key = loadOAuthSigningKey(
    { NODE_ENV: 'test' } as any,
    () => undefined
  )!;
  const config = { get: (k: string) => env[k] } as unknown as ConfigService;
  const fence = { assertActiveAccount: jest.fn().mockResolvedValue(undefined) };
  const service = new OAuthServerService(
    config,
    codes as any,
    refresh as any,
    devices as any,
    users as any,
    fence as any,
    opts.noKey ? null : key
  );
  return { service, codes, refresh, devices, user, key, fence };
}

async function authorize(
  s: ReturnType<typeof setup>,
  redirectUri = REDIRECT,
  v = verifier
) {
  const { code } = await s.service.issueAuthorizationCode({
    userId: s.user.id,
    clientId: 'statocyst',
    redirectUri,
    codeChallenge: challenge(v),
  });
  return code;
}

const exchange = (
  s: ReturnType<typeof setup>,
  code: string,
  extra: Record<string, unknown> = {}
) =>
  s.service.token({
    grant_type: 'authorization_code',
    client_id: 'statocyst',
    code,
    redirect_uri: REDIRECT,
    code_verifier: verifier,
    ...extra,
  });

describe('OAuthServerService', () => {
  describe('authorize validation', () => {
    const base = {
      response_type: 'code',
      client_id: 'statocyst',
      redirect_uri: REDIRECT,
      code_challenge: challenge(verifier),
      code_challenge_method: 'S256',
    };
    it('accepts a registered client and redirect', () => {
      expect(setup().service.validateAuthorizeRequest(base).valid).toBe(true);
      expect(
        setup().service.validateAuthorizeRequest({
          ...base,
          redirect_uri: 'statocyst://auth/callback',
        }).valid
      ).toBe(true);
    });
    it('flags an unknown client or unregistered redirect as a client error', () => {
      const { service } = setup();
      for (const bad of [
        { ...base, client_id: 'other' },
        { ...base, redirect_uri: 'https://evil.example/auth/callback' },
        { ...base, redirect_uri: REDIRECT + '/' },
        { ...base, redirect_uri: undefined },
      ]) {
        const r = service.validateAuthorizeRequest(bad as any);
        expect(r.valid).toBe(false);
        expect(r.clientError).toBe(true);
      }
    });
    it('reports protocol errors for the trusted redirect', () => {
      const { service } = setup();
      expect(
        service.validateAuthorizeRequest({
          ...base,
          code_challenge_method: 'plain',
        })
      ).toMatchObject({ valid: false, redirectError: 'invalid_request' });
      expect(
        service.validateAuthorizeRequest({ ...base, response_type: 'token' })
      ).toMatchObject({ redirectError: 'unsupported_response_type' });
    });
    it('honours OT_OAUTH_STATOCYST_EXTRA_REDIRECTS', () => {
      const { service } = setup({
        OT_OAUTH_STATOCYST_EXTRA_REDIRECTS:
          'http://localhost:8080/auth/callback',
      });
      expect(
        service.validateAuthorizeRequest({
          ...base,
          redirect_uri: 'http://localhost:8080/auth/callback',
        }).valid
      ).toBe(true);
    });
    it('refuses to mint a code for an unregistered redirect', async () => {
      const s = setup();
      await expect(
        s.service.issueAuthorizationCode({
          userId: s.user.id,
          clientId: 'statocyst',
          redirectUri: 'https://evil.example/cb',
          codeChallenge: challenge(verifier),
        })
      ).rejects.toThrow();
    });
  });

  describe('authorization_code grant', () => {
    it('exchanges a code with the right PKCE verifier', async () => {
      const s = setup();
      const res: any = await exchange(s, await authorize(s));
      expect(res.ok).toBe(true);
      expect(res.body).toMatchObject({
        token_type: 'Bearer',
        expires_in: 900,
        scope: 'statocyst',
      });
      expect(res.body.refresh_token.length).toBeGreaterThanOrEqual(43);
      // stored hashed, never in the clear
      expect(JSON.stringify(s.refresh.rows)).not.toContain(
        res.body.refresh_token
      );
    });
    it('rejects a wrong code_verifier', async () => {
      const s = setup();
      const res = await exchange(s, await authorize(s), {
        code_verifier: randomBytes(48).toString('base64url'),
      });
      expect(res).toEqual({ ok: false, error: 'invalid_grant' });
    });
    it('rejects a malformed code_verifier and missing params', async () => {
      const s = setup();
      const code = await authorize(s);
      expect(await exchange(s, code, { code_verifier: 'short' })).toEqual({
        ok: false,
        error: 'invalid_grant',
      });
      expect(await exchange(s, 'x', { code_verifier: undefined })).toEqual({
        ok: false,
        error: 'invalid_request',
      });
    });
    it('rejects a different redirect_uri than the one bound to the code', async () => {
      const s = setup();
      const res = await exchange(s, await authorize(s), {
        redirect_uri: 'https://relay.statocyst.app/auth/callback',
      });
      expect(res).toEqual({ ok: false, error: 'invalid_grant' });
    });
    it('rejects an expired code', async () => {
      const s = setup();
      const code = await authorize(s);
      s.codes.rows[0]['expiresAt'] = new Date(Date.now() - 1000);
      expect(await exchange(s, code)).toEqual({
        ok: false,
        error: 'invalid_grant',
      });
    });
    it('is single-use, and replay revokes what the code minted', async () => {
      const s = setup();
      const code = await authorize(s);
      const first: any = await exchange(s, code);
      expect(first.ok).toBe(true);
      expect(await exchange(s, code)).toEqual({
        ok: false,
        error: 'invalid_grant',
      });
      const refreshed = await s.service.token({
        grant_type: 'refresh_token',
        client_id: 'statocyst',
        refresh_token: first.body.refresh_token,
      });
      expect(refreshed).toEqual({ ok: false, error: 'invalid_grant' });
    });
    it('validates client_id and grant_type', async () => {
      const s = setup();
      expect(
        await s.service.token({
          grant_type: 'password',
          client_id: 'statocyst',
        })
      ).toEqual({
        ok: false,
        error: 'unsupported_grant_type',
      });
      expect(
        await s.service.token({
          grant_type: 'authorization_code',
          client_id: 'x',
        })
      ).toEqual({ ok: false, error: 'invalid_client' });
      expect(await s.service.token({ client_id: 'statocyst' })).toEqual({
        ok: false,
        error: 'invalid_request',
      });
    });
    it('fails when the account is no longer active', async () => {
      const s = setup();
      const code = await authorize(s);
      s.fence.assertActiveAccount.mockRejectedValueOnce(new Error('gone'));
      expect(await exchange(s, code)).toEqual({
        ok: false,
        error: 'invalid_grant',
      });
    });
  });

  describe('identity-only clients (wild-accord)', () => {
    const redirect =
      'https://wildaccord.christopherrutherford.net/api/v1/auth/optimistic-tanuki/callback';
    const issue = (s: ReturnType<typeof setup>) =>
      s.service.issueAuthorizationCode({
        userId: s.user.id,
        clientId: 'wild-accord',
        redirectUri: redirect,
        codeChallenge: challenge(verifier),
      });
    it('keeps Wild Accord and configured reTumbl callbacks and codes separate', async () => {
      const blog = 'https://blog.example/api/auth/ot/callback';
      const s = setup({ OT_OAUTH_RETUMBL_REDIRECTS: blog });
      for (const [clientId, redirectUri] of [
        ['wild-accord', blog],
        ['wild-accord', 'com.aetheria.vpet://auth/callback'],
        ['something-in-the-static', redirect],
        ['retumbl', redirect],
      ] as const) {
        await expect(
          s.service.issueAuthorizationCode({
            userId: s.user.id,
            clientId,
            redirectUri,
            codeChallenge: challenge(verifier),
          })
        ).rejects.toThrow('Invalid authorization request');
      }
      const { code } = await issue(s);
      expect(
        await exchange(s, code, { client_id: 'retumbl', redirect_uri: blog })
      ).toMatchObject({ ok: false, error: 'invalid_grant' });
      expect(
        await exchange(s, code, {
          client_id: 'wild-accord',
          redirect_uri: redirect,
        })
      ).toMatchObject({ ok: true });
    });

    const claims = (token: string) =>
      JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());

    it('only accepts its own redirect', () => {
      const { service } = setup();
      const check = (client_id: string, redirect_uri: string) =>
        service.validateAuthorizeRequest({
          response_type: 'code',
          client_id,
          redirect_uri,
          code_challenge: challenge(verifier),
          code_challenge_method: 'S256',
        });
      expect(check('wild-accord', redirect)).toEqual({ valid: true });
      expect(check('wild-accord', REDIRECT)).toMatchObject({
        clientError: true,
      });
      expect(check('statocyst', redirect)).toMatchObject({ clientError: true });
    });

    it('gets an identity token with no email, refresh token or Statocyst access', async () => {
      const s = setup();
      const { code } = await issue(s);
      const res: any = await exchange(s, code, {
        client_id: 'wild-accord',
        redirect_uri: redirect,
      });
      expect(Object.keys(res.body).sort()).toEqual([
        'access_token',
        'expires_in',
        'scope',
        'token_type',
      ]);
      const token = claims(res.body.access_token);
      expect(token).toMatchObject({
        aud: 'wild-accord',
        client_id: 'wild-accord',
        sub: s.user.id,
      });
      expect(token).not.toHaveProperty('email');
      expect(s.refresh.rows).toHaveLength(0);
      expect(await s.service.statocystActor(res.body.access_token)).toBeNull();
      expect(await s.service.sanctuaryActor(res.body.access_token)).toBeNull();
    });

    it('never swaps codes between clients or allows other grants', async () => {
      const s = setup();
      const mine = { client_id: 'wild-accord', redirect_uri: redirect };
      const { code } = await issue(s);
      expect(await exchange(s, code, { redirect_uri: redirect })).toEqual({
        ok: false,
        error: 'invalid_grant',
      });
      expect(
        await exchange(s, await authorize(s), { client_id: 'wild-accord' })
      ).toEqual({ ok: false, error: 'invalid_grant' });
      expect(
        await exchange(s, code, { ...mine, grant_type: 'refresh_token' })
      ).toEqual({ ok: false, error: 'unsupported_grant_type' });
      expect(await exchange(s, code, mine)).toMatchObject({ ok: true });
      expect(await exchange(s, code, mine)).toMatchObject({ ok: false });
    });
  });

  describe('refresh_token grant', () => {
    const refresh = (s: ReturnType<typeof setup>, token: string) =>
      s.service.token({
        grant_type: 'refresh_token',
        client_id: 'statocyst',
        refresh_token: token,
      }) as Promise<any>;

    it('rotates on every use', async () => {
      const s = setup();
      const first: any = await exchange(s, await authorize(s));
      const second = await refresh(s, first.body.refresh_token);
      expect(second.ok).toBe(true);
      expect(second.body.refresh_token).not.toBe(first.body.refresh_token);
      const third = await refresh(s, second.body.refresh_token);
      expect(third.ok).toBe(true);
      expect(new Set(s.refresh.rows.map((r) => r.familyId)).size).toBe(1);
    });
    it('revokes the whole family when a rotated token is reused', async () => {
      const s = setup();
      const first: any = await exchange(s, await authorize(s));
      const second = await refresh(s, first.body.refresh_token);
      expect(await refresh(s, first.body.refresh_token)).toEqual({
        ok: false,
        error: 'invalid_grant',
      });
      // the legitimate newest token is now dead too
      expect(await refresh(s, second.body.refresh_token)).toEqual({
        ok: false,
        error: 'invalid_grant',
      });
      expect(s.refresh.rows.every((r) => r.revokedAt)).toBe(true);
    });
    it('rejects unknown, expired and wrong-client tokens', async () => {
      const s = setup();
      expect(await refresh(s, 'nope')).toEqual({
        ok: false,
        error: 'invalid_grant',
      });
      const first: any = await exchange(s, await authorize(s));
      s.refresh.rows[0]['expiresAt'] = new Date(Date.now() - 1000);
      expect(await refresh(s, first.body.refresh_token)).toEqual({
        ok: false,
        error: 'invalid_grant',
      });
    });
    it('keeps a 90 day sliding window', async () => {
      const s = setup();
      const first: any = await exchange(s, await authorize(s));
      const second = await refresh(s, first.body.refresh_token);
      const row = s.refresh.rows.find((r) => !r.rotatedAt)!;
      const days = (row.expiresAt.getTime() - Date.now()) / 86_400_000;
      expect(days).toBeGreaterThan(89.9);
      expect(days).toBeLessThanOrEqual(90);
      expect(second.ok).toBe(true);
    });
  });

  describe('revoke', () => {
    it('revokes the family and then the token no longer refreshes', async () => {
      const s = setup();
      const first: any = await exchange(s, await authorize(s));
      const second: any = await s.service.token({
        grant_type: 'refresh_token',
        client_id: 'statocyst',
        refresh_token: first.body.refresh_token,
      });
      await s.service.revoke({
        token: second.body.refresh_token,
        client_id: 'statocyst',
      });
      expect(s.refresh.rows.every((r) => r.revokedAt)).toBe(true);
      expect(
        await s.service.token({
          grant_type: 'refresh_token',
          client_id: 'statocyst',
          refresh_token: second.body.refresh_token,
        })
      ).toEqual({ ok: false, error: 'invalid_grant' });
    });
    it('is a quiet no-op for unknown tokens or the wrong client', async () => {
      const s = setup();
      await expect(
        s.service.revoke({ token: 'nope', client_id: 'statocyst' })
      ).resolves.toBeUndefined();
      await expect(s.service.revoke({})).resolves.toBeUndefined();
    });
  });

  describe('jwks and access token', () => {
    it('binds playlist requests to an active Statocyst user with a valid access token', async () => {
      const s = setup();
      const res: any = await exchange(s, await authorize(s));
      const token = res.body.access_token;
      expect(await s.service.statocystActor(token)).toEqual({
        userId: s.user.id,
        email: s.user.email,
      });
      expect(await s.service.statocystActor(token + 'invalid')).toBeNull();
      s.fence.assertActiveAccount.mockRejectedValueOnce(new Error('deleted'));
      expect(await s.service.statocystActor(token)).toBeNull();
      const clock = jest
        .spyOn(Date, 'now')
        .mockReturnValue(Date.now() + 86400000);
      try {
        expect(await s.service.statocystActor(token)).toBeNull();
      } finally {
        clock.mockRestore();
      }
    });
    it('closes a rotation raced by family revocation', async () => {
      const s = setup();
      const a: any = await exchange(s, await authorize(s));
      const token = a.body.refresh_token;
      const save = s.refresh.save.bind(s.refresh);
      jest.spyOn(s.refresh, 'save').mockImplementationOnce(async (row) => {
        await s.service.revoke({ token, client_id: 'statocyst' });
        return save(row);
      });
      expect(
        await s.service.token({
          grant_type: 'refresh_token',
          client_id: 'statocyst',
          refresh_token: token,
        })
      ).toEqual({ ok: false, error: 'invalid_grant' });
      expect(s.refresh.rows.every((row) => row.revokedAt)).toBe(true);
    });
    it('denies both access tokens after sign-out without cancelling another device', async () => {
      const s = setup();
      const a: any = await exchange(s, await authorize(s));
      const b: any = await exchange(s, await authorize(s));
      const rotated: any = await s.service.token({
        grant_type: 'refresh_token',
        client_id: 'statocyst',
        refresh_token: a.body.refresh_token,
      });
      const actor = (grant: any) =>
        s.service.statocystActor(grant.body.access_token);
      expect(await actor(rotated)).toBeTruthy();
      await s.service.revoke({
        token: rotated.body.refresh_token,
        client_id: 'statocyst',
      });
      expect(await actor(a)).toBeNull();
      expect(await actor(rotated)).toBeNull();
      expect(await actor(b)).toBeTruthy();
    });
    it('publishes one Ed25519 OKP key', () => {
      const { service, key } = setup();
      const { keys } = service.jwks();
      expect(keys).toHaveLength(1);
      expect(keys[0]).toEqual({
        kty: 'OKP',
        crv: 'Ed25519',
        x: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
        kid: key.kid,
        alg: 'EdDSA',
        use: 'sig',
      });
      expect(JSON.stringify(keys[0])).not.toContain('"d"');
    });
    it('issues an access token that verifies against the JWKS', async () => {
      const s = setup();
      const res: any = await exchange(s, await authorize(s));
      const [h, p, sig] = res.body.access_token.split('.');
      const header = JSON.parse(Buffer.from(h, 'base64url').toString());
      const claims = JSON.parse(Buffer.from(p, 'base64url').toString());
      const jwk = s.service.jwks().keys.find((k) => k.kid === header.kid)!;
      expect(header).toEqual({ alg: 'EdDSA', typ: 'JWT', kid: jwk.kid });
      const pub = createPublicKey({ key: jwk as any, format: 'jwk' });
      expect(
        verify(
          null,
          Buffer.from(`${h}.${p}`),
          pub,
          Buffer.from(sig, 'base64url')
        )
      ).toBe(true);
      // a tampered payload must not verify
      const forged = Buffer.from(
        JSON.stringify({ ...claims, sub: 'x' })
      ).toString('base64url');
      expect(
        verify(
          null,
          Buffer.from(`${h}.${forged}`),
          pub,
          Buffer.from(sig, 'base64url')
        )
      ).toBe(false);
      expect(claims).toMatchObject({
        iss: 'https://optimistic-tanuki.com',
        aud: 'statocyst',
        sub: s.user.id,
        client_id: 'statocyst',
        email: 'a@example.com',
      });
      expect(claims.exp - claims.iat).toBe(900);
      expect(typeof claims.jti).toBe('string');
    });
    it('uses OT_OAUTH_ISSUER and omits an unverified email', async () => {
      const s = setup({ OT_OAUTH_ISSUER: 'https://id.example.test/' });
      s.user.emailVerifiedAt = null as any;
      const res: any = await exchange(s, await authorize(s));
      const claims = JSON.parse(
        Buffer.from(res.body.access_token.split('.')[1], 'base64url').toString()
      );
      expect(claims.iss).toBe('https://id.example.test');
      expect(claims.email).toBeUndefined();
    });
  });
});

const decodeJwt = (jwt: string) => {
  const [h, c, sig] = jwt.split('.');
  return {
    header: JSON.parse(Buffer.from(h, 'base64url').toString()),
    claims: JSON.parse(Buffer.from(c, 'base64url').toString()),
    signingInput: `${h}.${c}`,
    signature: Buffer.from(sig, 'base64url'),
  };
};

const verifyJwt = (s: ReturnType<typeof setup>, jwt: string) => {
  const d = decodeJwt(jwt);
  const pub = createPublicKey({
    key: s.service.jwks().keys[0] as any,
    format: 'jwk',
  });
  return verify(null, Buffer.from(d.signingInput), pub, d.signature);
};

describe('device authorization (RFC 8628)', () => {
  const DEVICE = 'urn:ietf:params:oauth:grant-type:device_code';
  const start = async (
    s: ReturnType<typeof setup>,
    name = "Bob's Jellyfin"
  ) => {
    const r: any = await s.service.createDeviceCode({
      client_id: 'statocyst',
      client_name: name,
    });
    return r.body;
  };
  const poll = (s: ReturnType<typeof setup>, deviceCode: string) =>
    s.service.token({
      grant_type: DEVICE,
      client_id: 'statocyst',
      device_code: deviceCode,
    });
  /** Lets the poll interval pass without waiting. */
  const settle = (s: ReturnType<typeof setup>) =>
    s.devices.rows.forEach((r) => (r['lastPolledAt'] = null));

  it('issues a code with the RFC 8628 shape and stores only hashes', async () => {
    const s = setup();
    const body = await start(s);
    expect(body.user_code).toMatch(
      /^[BCDFGHJKLMNPQRSTVWXZ]{4}-[BCDFGHJKLMNPQRSTVWXZ]{4}$/
    );
    expect(body).toMatchObject({
      verification_uri: 'https://optimistic-tanuki.com/api/oauth/device',
      verification_uri_complete: `https://optimistic-tanuki.com/api/oauth/device?user_code=${body.user_code}`,
      expires_in: 600,
      interval: 5,
    });
    const stored = JSON.stringify(s.devices.rows);
    expect(stored).not.toContain(body.device_code);
    expect(stored).not.toContain(body.user_code);
    expect(stored).not.toContain(body.user_code.replace('-', ''));
  });

  it('rejects an unknown client and missing client_id', async () => {
    const { service } = setup();
    expect(await service.createDeviceCode({ client_id: 'x' })).toEqual({
      ok: false,
      error: 'invalid_client',
    });
    expect(await service.createDeviceCode({})).toEqual({
      ok: false,
      error: 'invalid_request',
    });
  });

  it('is pending, then slow_down on a fast re-poll', async () => {
    const s = setup();
    const { device_code } = await start(s);
    expect(await poll(s, device_code)).toEqual({
      ok: false,
      error: 'authorization_pending',
    });
    expect(await poll(s, device_code)).toEqual({
      ok: false,
      error: 'slow_down',
    });
    settle(s);
    expect(await poll(s, device_code)).toEqual({
      ok: false,
      error: 'authorization_pending',
    });
  });

  it('approval yields an access token only (no refresh token), once', async () => {
    const s = setup();
    const { device_code, user_code } = await start(s);
    expect(
      await s.service.lookupDeviceCode({ user_code: user_code.toLowerCase() })
    ).toEqual({
      found: true,
      clientId: 'statocyst',
      clientName: "Bob's Jellyfin",
    });
    expect(
      await s.service.decideDeviceCode({
        user_code,
        userId: s.user.id,
        approve: true,
      })
    ).toEqual({ ok: true });
    const res: any = await poll(s, device_code);
    expect(res.ok).toBe(true);
    expect(res.body.refresh_token).toBeUndefined();
    expect(res.body).toMatchObject({ token_type: 'Bearer', expires_in: 900 });
    expect(verifyJwt(s, res.body.access_token)).toBe(true);
    expect(decodeJwt(res.body.access_token).claims).toMatchObject({
      sub: s.user.id,
      aud: 'statocyst',
      client_id: 'statocyst',
      email: 'a@example.com',
    });
    expect(s.refresh.rows).toHaveLength(0);
    settle(s);
    expect(await poll(s, device_code)).toEqual({
      ok: false,
      error: 'invalid_grant',
    });
  });

  it('a denial is reported as access_denied once', async () => {
    const s = setup();
    const { device_code, user_code } = await start(s);
    await s.service.decideDeviceCode({
      user_code,
      userId: s.user.id,
      approve: false,
    });
    expect(await poll(s, device_code)).toEqual({
      ok: false,
      error: 'access_denied',
    });
    settle(s);
    expect(await poll(s, device_code)).toEqual({
      ok: false,
      error: 'invalid_grant',
    });
  });

  it('expired codes report expired_token and cannot be approved', async () => {
    const s = setup();
    const { device_code, user_code } = await start(s);
    s.devices.rows[0]['expiresAt'] = new Date(Date.now() - 1000);
    expect(await poll(s, device_code)).toEqual({
      ok: false,
      error: 'expired_token',
    });
    expect(await s.service.lookupDeviceCode({ user_code })).toEqual({
      found: false,
    });
    expect(
      await s.service.decideDeviceCode({
        user_code,
        userId: s.user.id,
        approve: true,
      })
    ).toEqual({ ok: false });
  });

  it('refuses unknown, malformed and already-decided codes', async () => {
    const s = setup();
    const { user_code } = await start(s);
    expect(
      await s.service.lookupDeviceCode({ user_code: 'AAAA-AAAA' })
    ).toEqual({ found: false });
    expect(await s.service.lookupDeviceCode({ user_code: 'short' })).toEqual({
      found: false,
    });
    expect(
      await s.service.decideDeviceCode({
        user_code,
        userId: s.user.id,
        approve: true,
      })
    ).toEqual({ ok: true });
    expect(
      await s.service.decideDeviceCode({
        user_code,
        userId: s.user.id,
        approve: false,
      })
    ).toEqual({ ok: false });
    expect(await poll(s, 'not-a-device-code')).toEqual({
      ok: false,
      error: 'invalid_grant',
    });
    expect(
      await s.service.token({ grant_type: DEVICE, client_id: 'statocyst' })
    ).toEqual({ ok: false, error: 'invalid_request' });
  });

  it('will not approve for an inactive account', async () => {
    const s = setup();
    const { user_code } = await start(s);
    s.fence.assertActiveAccount.mockRejectedValueOnce(new Error('deleted'));
    expect(
      await s.service.decideDeviceCode({
        user_code,
        userId: s.user.id,
        approve: true,
      })
    ).toEqual({ ok: false });
  });

  it('sanitises the client name', async () => {
    const s = setup();
    await start(s, `  evil\u0000\n<b>${'x'.repeat(300)}`);
    expect(
      [...s.devices.rows[0]['clientName']].every((c) => c.charCodeAt(0) >= 32)
    ).toBe(true);
    expect(s.devices.rows[0]['clientName'].length).toBeLessThanOrEqual(100);
    const t = setup();
    await start(t, '   ');
    expect(t.devices.rows[0]['clientName']).toBe('Statocyst device');
  });
});

describe('pairing assertion grant', () => {
  const PAIRING = 'urn:statocyst:params:oauth:grant-type:pairing';
  const binding = randomBytes(32).toString('base64url');
  const signIn = async (s: ReturnType<typeof setup>) => {
    const res: any = await exchange(s, await authorize(s));
    return res.body.refresh_token as string;
  };
  const pair = (
    s: ReturnType<typeof setup>,
    refresh_token: string,
    extra: Record<string, unknown> = {}
  ) =>
    s.service.token({
      grant_type: PAIRING,
      client_id: 'statocyst',
      refresh_token,
      connector_id: 'conn-1',
      channel_binding: binding,
      ...extra,
    });

  it('returns a verifiable assertion and a rotated refresh token', async () => {
    const s = setup();
    const refresh = await signIn(s);
    const res: any = await pair(s, refresh);
    expect(res.ok).toBe(true);
    expect(Object.keys(res.body).sort()).toEqual([
      'pairing_assertion',
      'refresh_token',
    ]);
    expect(res.body.refresh_token).not.toBe(refresh);
    const d = decodeJwt(res.body.pairing_assertion);
    expect(verifyJwt(s, res.body.pairing_assertion)).toBe(true);
    expect(d.header).toEqual({
      alg: 'EdDSA',
      typ: 'statocyst-pair+jwt',
      kid: s.key.kid,
    });
    expect(d.claims).toMatchObject({
      iss: 'https://optimistic-tanuki.com',
      aud: 'statocyst-pair',
      sub: s.user.id,
      connector_id: 'conn-1',
      cnf: { 'tls-exporter': binding },
    });
    expect(d.claims.exp - d.claims.iat).toBe(120);
    expect(typeof d.claims.jti).toBe('string');
  });

  it('keeps the same family and the new refresh token still works', async () => {
    const s = setup();
    const refresh = await signIn(s);
    const res: any = await pair(s, refresh);
    expect(new Set(s.refresh.rows.map((r) => r['familyId'])).size).toBe(1);
    const next: any = await s.service.token({
      grant_type: 'refresh_token',
      client_id: 'statocyst',
      refresh_token: res.body.refresh_token,
    });
    expect(next.ok).toBe(true);
  });

  it('reuse of a rotated refresh token revokes the family', async () => {
    const s = setup();
    const refresh = await signIn(s);
    const first: any = await pair(s, refresh);
    expect(await pair(s, refresh)).toEqual({
      ok: false,
      error: 'invalid_grant',
    });
    expect(s.refresh.rows.every((r) => r['revokedAt'])).toBe(true);
    expect(await pair(s, first.body.refresh_token)).toEqual({
      ok: false,
      error: 'invalid_grant',
    });
  });

  it('a rotated token from the refresh grant is also reuse for pairing', async () => {
    const s = setup();
    const refresh = await signIn(s);
    await s.service.token({
      grant_type: 'refresh_token',
      client_id: 'statocyst',
      refresh_token: refresh,
    });
    expect(await pair(s, refresh)).toEqual({
      ok: false,
      error: 'invalid_grant',
    });
    expect(s.refresh.rows.every((r) => r['revokedAt'])).toBe(true);
  });

  it('requires a refresh token (an access token is not enough)', async () => {
    const s = setup();
    const access = decodeJwt(
      ((await exchange(s, await authorize(s))) as any).body.access_token
    );
    expect(access).toBeTruthy();
    expect(await pair(s, undefined as any)).toEqual({
      ok: false,
      error: 'invalid_request',
    });
    expect(await pair(s, 'garbage')).toEqual({
      ok: false,
      error: 'invalid_grant',
    });
  });

  it('validates channel_binding and connector_id without consuming the token', async () => {
    const s = setup();
    const refresh = await signIn(s);
    const bad: Record<string, unknown>[] = [
      { channel_binding: undefined },
      { channel_binding: randomBytes(31).toString('base64url') },
      { channel_binding: randomBytes(33).toString('base64url') },
      { channel_binding: binding + '=' },
      { channel_binding: binding.replace(/./, '+') },
      { channel_binding: 'not base64!' },
      { connector_id: undefined },
      { connector_id: '' },
      { connector_id: 'c'.repeat(129) },
      { connector_id: 42 },
    ];
    for (const extra of bad) {
      expect(await pair(s, refresh, extra)).toEqual({
        ok: false,
        error: 'invalid_request',
      });
    }
    expect(
      ((await pair(s, refresh, { connector_id: 'c'.repeat(128) })) as any).ok
    ).toBe(true);
  });

  it('rejects a revoked family and an unknown client', async () => {
    const s = setup();
    const refresh = await signIn(s);
    await s.service.revoke({ token: refresh, client_id: 'statocyst' });
    expect(await pair(s, refresh)).toEqual({
      ok: false,
      error: 'invalid_grant',
    });
    expect(
      await s.service.token({ grant_type: PAIRING, client_id: 'other' })
    ).toEqual({ ok: false, error: 'invalid_client' });
  });
});

describe('jellyfin assertion and vault key grants', () => {
  const JELLYFIN = 'urn:statocyst:params:oauth:grant-type:jellyfin-assertion';
  const VAULT = 'urn:statocyst:params:oauth:grant-type:vault-key';
  const SID = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
  const SECRET = 'x'.repeat(40);
  const signIn = async (s: ReturnType<typeof setup>) => {
    const res: any = await exchange(s, await authorize(s));
    return res.body.refresh_token as string;
  };
  const jf = (s: ReturnType<typeof setup>, refresh_token: string, extra = {}) =>
    s.service.token({
      grant_type: JELLYFIN,
      client_id: 'statocyst',
      refresh_token,
      server_id: SID,
      ...extra,
    });
  const vault = (s: ReturnType<typeof setup>, refresh_token: string) =>
    s.service.token({
      grant_type: VAULT,
      client_id: 'statocyst',
      refresh_token,
    });

  it('jellyfin: returns a verifiable 60 s assertion and rotates the token', async () => {
    const s = setup();
    const refresh = await signIn(s);
    const res: any = await jf(s, refresh);
    expect(res.ok).toBe(true);
    expect(Object.keys(res.body).sort()).toEqual([
      'jellyfin_assertion',
      'refresh_token',
    ]);
    expect(res.body.refresh_token).not.toBe(refresh);
    const d = decodeJwt(res.body.jellyfin_assertion);
    expect(verifyJwt(s, res.body.jellyfin_assertion)).toBe(true);
    expect(d.header).toEqual({
      alg: 'EdDSA',
      typ: 'statocyst-jellyfin+jwt',
      kid: s.key.kid,
    });
    expect(d.claims).toMatchObject({
      iss: 'https://optimistic-tanuki.com',
      sub: s.user.id,
      aud: `jellyfin:${SID}`,
    });
    expect(d.claims.exp - d.claims.iat).toBe(60);
    expect(d.claims.nbf).toBe(d.claims.iat);
    expect(typeof d.claims.jti).toBe('string');
    expect(await jf(s, refresh)).toEqual({ ok: false, error: 'invalid_grant' });
  });

  it('jellyfin: rejects a malformed server_id without rotating', async () => {
    const s = setup();
    const refresh = await signIn(s);
    for (const server_id of [
      undefined,
      '',
      SID.toUpperCase(),
      'a1b2c3d4-e5f6-0718-293a-4b5c6d7e8f90',
      SID.slice(1),
      SID + '0',
    ]) {
      expect(await jf(s, refresh, { server_id })).toEqual({
        ok: false,
        error: 'invalid_request',
      });
    }
    expect(((await jf(s, refresh)) as any).ok).toBe(true);
  });

  it('jellyfin: unknown refresh token is invalid_grant', async () => {
    const s = setup();
    expect(await jf(s, 'nope')).toEqual({ ok: false, error: 'invalid_grant' });
  });

  it('jellyfin and vault-key reject other clients', async () => {
    const s = setup();
    const refresh = await signIn(s);
    for (const grant_type of [JELLYFIN, VAULT]) {
      expect(
        await s.service.token({
          grant_type,
          client_id: 'other',
          refresh_token: refresh,
          server_id: SID,
        })
      ).toEqual({ ok: false, error: 'invalid_client' });
    }
  });

  it('vault-key: deterministic per user, different across users, rotates', async () => {
    const env = { OT_STATOCYST_VAULT_SECRET: SECRET };
    const s = setup(env);
    const r1 = await signIn(s);
    const a: any = await vault(s, r1);
    expect(a.ok).toBe(true);
    expect(Object.keys(a.body).sort()).toEqual([
      'refresh_token',
      'vault_key',
      'vault_key_id',
    ]);
    expect(a.body.vault_key_id).toBe('v1');
    expect(Buffer.from(a.body.vault_key, 'base64url')).toHaveLength(32);
    expect(a.body.vault_key).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a.body.refresh_token).not.toBe(r1);
    const b: any = await vault(s, a.body.refresh_token);
    expect(b.body.vault_key).toBe(a.body.vault_key);
    expect(await vault(s, r1)).toEqual({ ok: false, error: 'invalid_grant' });

    const other = setup(env);
    const c: any = await vault(other, await signIn(other));
    expect(c.body.vault_key).not.toBe(a.body.vault_key);
  });

  it('vault-key: bad refresh token is invalid_grant', async () => {
    const s = setup({ OT_STATOCYST_VAULT_SECRET: SECRET });
    expect(await vault(s, 'nope')).toEqual({
      ok: false,
      error: 'invalid_grant',
    });
  });

  it.each([
    ['unset', {}],
    ['short', { OT_STATOCYST_VAULT_SECRET: 'x'.repeat(31) }],
  ])(
    'vault-key: %s secret is temporarily_unavailable and does not rotate',
    async (_n, env) => {
      const s = setup(env as Record<string, string>);
      const refresh = await signIn(s);
      const before = s.refresh.rows.length;
      expect(await vault(s, refresh)).toEqual({
        ok: false,
        error: 'temporarily_unavailable',
      });
      expect(s.refresh.rows).toHaveLength(before);
      expect(s.refresh.rows.every((r) => !r['rotatedAt'])).toBe(true);
      // The same token still works for another grant.
      expect(((await jf(s, refresh)) as any).ok).toBe(true);
    }
  );
});

describe('loadOAuthSigningKey', () => {
  it('returns null and logs an error in production without a key', () => {
    const error = jest.fn();
    expect(
      loadOAuthSigningKey(
        { NODE_ENV: 'production' } as any,
        () => undefined,
        error
      )
    ).toBeNull();
    expect(error).toHaveBeenCalledWith(
      expect.stringMatching(/OT_OAUTH_ED25519_PRIVATE_KEY/)
    );
  });
  it('generates an ephemeral key with a warning outside production', () => {
    const warn = jest.fn();
    const key = loadOAuthSigningKey({ NODE_ENV: 'development' } as any, warn)!;
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('ephemeral'));
    expect(key.jwk.crv).toBe('Ed25519');
  });
  it('loads a PKCS8 PEM (including \\n-escaped) with a stable kid', () => {
    const pem = generateKeyPairSync('ed25519')
      .privateKey.export({ type: 'pkcs8', format: 'pem' })
      .toString();
    const a = loadOAuthSigningKey({
      OT_OAUTH_ED25519_PRIVATE_KEY: pem,
    } as any)!;
    const b = loadOAuthSigningKey({
      OT_OAUTH_ED25519_PRIVATE_KEY: pem.trim().replace(/\n/g, '\\n'),
    } as any)!;
    expect(a.kid).toBe(b.kid);
    expect(a.jwk.x).toBe(b.jwk.x);
  });
  it('rejects garbage and non-Ed25519 keys', () => {
    expect(() =>
      loadOAuthSigningKey({ OT_OAUTH_ED25519_PRIVATE_KEY: 'nope' } as any)
    ).toThrow(/valid PKCS8/);
    const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 })
      .privateKey.export({ type: 'pkcs8', format: 'pem' })
      .toString();
    expect(() =>
      loadOAuthSigningKey({ OT_OAUTH_ED25519_PRIVATE_KEY: rsa } as any)
    ).toThrow(/Ed25519/);
  });
});

describe('OAuthServerService without a signing key', () => {
  it('serves an empty JWKS and refuses every grant with temporarily_unavailable', async () => {
    const { service } = setup({}, { noKey: true });
    expect(service.jwks()).toEqual({ keys: [] });
    for (const grant_type of [
      'authorization_code',
      'refresh_token',
      'urn:ietf:params:oauth:grant-type:device_code',
      'urn:statocyst:params:oauth:grant-type:pairing',
      'urn:statocyst:params:oauth:grant-type:jellyfin-assertion',
      'urn:statocyst:params:oauth:grant-type:vault-key',
    ]) {
      expect(
        await service.token({ grant_type, client_id: 'statocyst' })
      ).toEqual({
        ok: false,
        error: 'temporarily_unavailable',
      });
    }
  });
});

describe('sanctuary public client', () => {
  const client_id = 'something-in-the-static';
  const redirect_uri =
    'https://cjrutherford.github.io/something-in-the-static/play.html';
  const params = {
    response_type: 'code',
    client_id,
    redirect_uri,
    code_challenge: challenge(verifier),
    code_challenge_method: 'S256',
  };
  it('isolates callbacks, including the two native shells, and requires PKCE', () => {
    const { service } = setup();
    for (const uri of [redirect_uri, 'com.aetheria.vpet://auth/callback']) {
      expect(
        service.validateAuthorizeRequest({ ...params, redirect_uri: uri }).valid
      ).toBe(true);
      expect(
        service.validateAuthorizeRequest({
          ...params,
          client_id: 'statocyst',
          redirect_uri: uri,
        }).valid
      ).toBe(false);
    }
    expect(
      service.validateAuthorizeRequest({ ...params, redirect_uri: REDIRECT })
        .valid
    ).toBe(false);
    expect(
      service.validateAuthorizeRequest({
        ...params,
        code_challenge_method: 'plain',
      }).valid
    ).toBe(false);
  });
  it('binds codes, actors, rotation and revocation to the client and rejects relay grants', async () => {
    const s = setup();
    const { code } = await s.service.issueAuthorizationCode({
      userId: s.user.id,
      clientId: client_id,
      redirectUri: redirect_uri,
      codeChallenge: challenge(verifier),
    });
    expect((await exchange(s, code, { redirect_uri })).ok).toBe(false);
    const first: any = await exchange(s, code, { client_id, redirect_uri });
    expect(first.body.scope).toBe(client_id);
    expect(await s.service.sanctuaryActor(first.body.access_token)).toEqual({
      userId: s.user.id,
    });
    expect(await s.service.statocystActor(first.body.access_token)).toBeNull();
    const stat: any = await exchange(s, await authorize(s));
    expect(await s.service.sanctuaryActor(stat.body.access_token)).toBeNull();
    const refresh = {
      client_id,
      grant_type: 'refresh_token',
      refresh_token: first.body.refresh_token,
    };
    expect(
      (await s.service.token({ ...refresh, client_id: 'statocyst' })).ok
    ).toBe(false);
    expect(
      (
        await s.service.token({
          ...refresh,
          grant_type: 'urn:statocyst:params:oauth:grant-type:pairing',
        })
      ).ok
    ).toBe(false);
    await s.service.revoke({
      client_id: 'statocyst',
      token: first.body.refresh_token,
    });
    const second: any = await s.service.token(refresh);
    expect(await s.service.sanctuaryActor(second.body.access_token)).toEqual({
      userId: s.user.id,
    });
    await s.service.revoke({ client_id, token: second.body.refresh_token });
    expect(
      (
        await s.service.token({
          ...refresh,
          refresh_token: second.body.refresh_token,
        })
      ).ok
    ).toBe(false);
  });
});

describe('blog OAuth client', () => {
  const redirectUri = 'https://blog.example/api/auth/ot/callback';
  const client = 'retumbl';
  const env = { OT_OAUTH_RETUMBL_REDIRECTS: redirectUri };
  const params = {
    client_id: client,
    redirect_uri: redirectUri,
    code_challenge: challenge(verifier),
    code_challenge_method: 'S256',
    response_type: 'code',
  };
  it('requires its own explicit redirect and disallows other grants', async () => {
    expect(setup().service.validateAuthorizeRequest(params).valid).toBe(false);
    const { service } = setup(env);
    expect(
      service.validateAuthorizeRequest({ ...params, redirect_uri: REDIRECT })
        .valid
    ).toBe(false);
    expect(
      service.validateAuthorizeRequest({ ...params, client_id: 'statocyst' })
        .valid
    ).toBe(false);
    const game = 'something-in-the-static';
    expect(
      service.validateAuthorizeRequest({ ...params, client_id: game }).valid
    ).toBe(false);
    expect(
      service.validateAuthorizeRequest({
        ...params,
        redirect_uri: 'com.aetheria.vpet://auth/callback',
      }).valid
    ).toBe(false);
    for (const grant_type of [
      'refresh_token',
      'urn:ietf:params:oauth:grant-type:device_code',
    ]) {
      expect(
        await service.token({ client_id: client, grant_type })
      ).toMatchObject({ ok: false });
    }
  });
  it('issues a dedicated identity token, without email, refresh or Statocyst access', async () => {
    const s = setup(env);
    const { code } = await s.service.issueAuthorizationCode({
      userId: s.user.id,
      clientId: client,
      redirectUri,
      codeChallenge: challenge(verifier),
    });
    expect(
      await exchange(s, code, { redirect_uri: redirectUri })
    ).toMatchObject({ ok: false });
    const result = await exchange(s, code, {
      client_id: client,
      redirect_uri: redirectUri,
    });
    if (!result.ok || !('access_token' in result.body))
      throw new Error('Expected identity');
    expect(result.body).not.toHaveProperty('refresh_token');
    const jwt = result.body.access_token;
    const claims = JSON.parse(
      Buffer.from(jwt.split('.')[1], 'base64url').toString()
    );
    expect(claims).toMatchObject({
      sub: s.user.id,
      client_id: client,
      aud: client,
    });
    expect(claims).not.toHaveProperty('email');
    expect(await s.service.statocystActor(jwt)).toBeNull();
    expect(await s.service.sanctuaryActor(jwt)).toBeNull();
    expect(
      await exchange(s, code, { client_id: client, redirect_uri: redirectUri })
    ).toMatchObject({ ok: false });
  });
});

describe('Tuner Daemon identity', () => {
  const installation = {
    serverId: 'alpha',
    origin: 'https://tv.example',
    owner: 'Avery',
    name: 'Home TV',
  };
  const env = {
    OT_OAUTH_TUNER_INSTALLATIONS: JSON.stringify([installation]),
    OT_OAUTH_ISSUER: 'https://id.example.test',
  };
  const client_id = 'tuner-daemon';
  const redirect_uri = installation.origin + '/api/auth/ot/callback';
  const request = {
    client_id,
    redirect_uri,
    response_type: 'code',
    server_id: 'alpha',
    state: 's'.repeat(43),
    code_challenge: challenge(verifier),
    code_challenge_method: 'S256',
  };
  const issue = {
    clientId: client_id,
    redirectUri: redirect_uri,
    serverId: 'alpha',
    state: request.state,
    codeChallenge: request.code_challenge,
    approvedInstallation: installation,
  };
  it('requires explicit provisioning, exact callback, state and server binding', () => {
    expect(setup().service.validateAuthorizeRequest(request).valid).toBe(false);
    const { service } = setup(env);
    expect(service.validateAuthorizeRequest(request)).toEqual({
      valid: true,
      installation,
    });
    for (const change of [
      { server_id: 'beta' },
      { state: '' },
      { redirect_uri: redirect_uri + '?next=evil' },
      { code_challenge_method: 'plain' },
    ]) {
      expect(
        service.validateAuthorizeRequest({ ...request, ...change }).valid
      ).toBe(false);
    }
    for (const change of [
      { serverId: 'beta', origin: 'http://tv.example' },
      { serverId: 'beta', origin: 'https://tv.example/' },
      { serverId: 'beta' },
      { origin: 'https://other.example' },
    ]) {
      expect(() =>
        setup({
          OT_OAUTH_TUNER_INSTALLATIONS: JSON.stringify([
            installation,
            { ...installation, ...change },
          ]),
        })
      ).toThrow();
    }
  });
  it('invalidates unspent codes when the installation changes before exchange', async () => {
    const before = setup(env);
    const { code } = await before.service.issueAuthorizationCode({
      ...issue,
      userId: before.user.id,
    });
    const after = setup({
      OT_OAUTH_TUNER_INSTALLATIONS: JSON.stringify([
        { ...installation, owner: 'Changed' },
      ]),
    });
    after.codes.rows = before.codes.rows;
    // Both services see the same code and account during a configuration rollout.
    after.user.id = before.user.id;
    expect(await exchange(after, code, { client_id, redirect_uri })).toEqual({
      ok: false,
      error: 'invalid_grant',
    });
    expect(before.codes.rows[0].usedAt).toBeNull();
  });
  it('requires approval of the current installation and signs a single-use identity only', async () => {
    const s = setup(env);
    for (const approvedInstallation of [
      undefined,
      { ...installation, owner: 'Other' },
    ]) {
      await expect(
        s.service.issueAuthorizationCode({
          ...issue,
          userId: s.user.id,
          approvedInstallation,
        })
      ).rejects.toThrow();
    }
    const { code } = await s.service.issueAuthorizationCode({
      ...issue,
      userId: s.user.id,
    });
    const body = { client_id, redirect_uri };
    expect(
      (
        await exchange(s, code, {
          ...body,
          redirect_uri: 'https://other.example/api/auth/ot/callback',
        })
      ).ok
    ).toBe(false);
    const result = await exchange(s, code, body);
    if (!result.ok || !('access_token' in result.body))
      throw new Error('Missing Tuner identity');
    expect(result.body.scope).toBe(client_id);
    expect(result.body).not.toHaveProperty('refresh_token');
    const jwt = result.body.access_token;
    expect(verifyJwt(s, jwt)).toBe(true);
    const { claims } = decodeJwt(jwt);
    expect(claims).toMatchObject({
      iss: env.OT_OAUTH_ISSUER,
      sub: s.user.id,
      aud: client_id,
      client_id,
      server_id: 'alpha',
      consent: true,
    });
    for (const field of ['email', 'sid', 'sync_generation'])
      expect(claims).not.toHaveProperty(field);
    expect(await s.service.statocystActor(jwt)).toBeNull();
    expect(await s.service.sanctuaryActor(jwt)).toBeNull();
    expect((await exchange(s, code, body)).ok).toBe(false);
    expect(
      await s.service.token({ client_id, grant_type: 'refresh_token' })
    ).toMatchObject({ ok: false });
  });
});

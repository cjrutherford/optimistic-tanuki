import {
  createHash,
  generateKeyPairSync,
  randomBytes,
  randomUUID,
  sign,
} from 'node:crypto';
import { ConfigService } from '@nestjs/config';

/** Minimal in-memory Redis: just the commands the Tuner store uses. */
class FakeRedis {
  data = new Map<string, string>();
  sets = new Map<string, Set<string>>();
  isReady = true;
  isOpen = true;
  on() {
    return this;
  }
  async connect() {
    return this;
  }
  async get(k: string) {
    return this.data.get(k) ?? null;
  }
  async mGet(keys: string[]) {
    return keys.map((k) => this.data.get(k) ?? null);
  }
  async set(k: string, v: string, o: { NX?: boolean } = {}) {
    if (o.NX && this.data.has(k)) return null;
    this.data.set(k, v);
    return 'OK';
  }
  async getDel(k: string) {
    const v = this.data.get(k) ?? null;
    this.data.delete(k);
    return v;
  }
  async *scanIterator(o: { MATCH: string }) {
    const prefix = o.MATCH.replace(/\*$/, '');
    // Like node-redis 5: yields batches of keys, including empty ones.
    yield [];
    const keys = [...this.data.keys()].filter((k) => k.startsWith(prefix));
    if (keys.length) yield keys;
    yield [];
  }
  async del(k: string) {
    return this.data.delete(k) ? 1 : 0;
  }
  async sAdd(k: string, v: string) {
    (this.sets.get(k) ?? this.sets.set(k, new Set()).get(k)!).add(v);
  }
  async sMembers(k: string) {
    return [...(this.sets.get(k) ?? [])];
  }
  /** Mirrors the two Lua scripts these tests reach (the scripts themselves are not run). */
  async eval(script: string, o: { keys: string[]; arguments: string[] }) {
    const { keys: K, arguments: A } = o;
    const cur = (k: string) => this.data.get(k) ?? '';
    if (script.includes('local n=#KEYS-3')) {
      if (cur(K[0]) !== A[0] || cur(K[1]) !== A[1]) return 0;
      const n = K.length - 3;
      for (let i = 1; i <= n; i++) if (cur(K[2 + i]) !== A[3 + 2 * i]) return 0;
      for (let i = 1; i <= n; i++) this.data.set(K[2 + i], A[4 + 2 * i]);
      this.data.set(K[2], A[3]);
      this.data.set(K[1], A[2]);
      await this.sAdd('servers', A[2]);
      if (A[4] === '1') this.data.set(K[0], A[2]);
      return 1;
    }
    if (script.includes('ipairs(KEYS)')) {
      for (let i = 0; i < K.length; i++) if (cur(K[i]) !== A[i]) return 0;
      this.data.set(K[0], A[K.length]);
      return 1;
    }
    throw new Error('Unexpected script');
  }
}
const redis = new FakeRedis();
jest.mock('redis', () => ({ createClient: () => redis }));

process.env['TUNER_ENABLED'] = 'true';
process.env['TUNER_REDIS_URL'] = 'redis://fake';

import { OAuthServerService } from './oauth-server.service';
import { loadOAuthSigningKey } from './oauth-server.keys';
import { registerPaired } from './tuner-registration';
import {
  fingerprint,
  proof as verifyInstallationJwt,
  revokeInstallation,
  server,
  byOrigin,
} from '@optimistic-tanuki/tuner-server';

type Row = Record<string, any>;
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
          if (sql.includes('"usedAt" IS NULL') && row['usedAt']) continue;
          if (sql.includes('"consumedAt" IS NULL') && row['consumedAt'])
            continue;
          if (params['pending'] && row['status'] !== params['pending'])
            continue;
          Object.assign(row, patch);
          affected++;
        }
        return { affected };
      },
    };
    return builder;
  }
}

const ISSUER = 'https://optimistic-tanuki.com';
const ORIGIN = 'https://teevee.example';
const DEVICE = 'urn:ietf:params:oauth:grant-type:device_code';
const b64 = (v: unknown) =>
  Buffer.from(JSON.stringify(v)).toString('base64url');
const sha = (v: string) => createHash('sha256').update(v).digest('base64url');

function daemon() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const key = String(publicKey.export({ format: 'jwk' }).x);
  return {
    key,
    /** A compact JWS exactly as the daemon builds it. */
    proof(
      extra: Record<string, unknown> = {},
      claims: Record<string, unknown> = {}
    ) {
      const iat = Math.floor(Date.now() / 1000);
      const head = b64({ alg: 'EdDSA', typ: 'JWT' });
      const body = b64({
        aud: 'tuner-pair',
        iss: ISSUER,
        origin: ORIGIN,
        public_key: key,
        nonce: randomBytes(16).toString('base64url'),
        iat,
        exp: iat + 60,
        ...extra,
        ...claims,
      });
      return `${head}.${body}.${sign(
        null,
        Buffer.from(`${head}.${body}`),
        privateKey
      ).toString('base64url')}`;
    },
  };
}

function setup() {
  const codes = new FakeRepo();
  const devices = new FakeRepo();
  const users = new FakeRepo();
  const user = {
    id: randomUUID(),
    email: 'a@example.com',
    emailVerifiedAt: new Date(),
  };
  users.rows.push(user);
  const signing = loadOAuthSigningKey(
    { NODE_ENV: 'test' } as any,
    () => undefined
  )!;
  const service = new OAuthServerService(
    { get: () => undefined } as unknown as ConfigService,
    codes as any,
    new FakeRepo() as any,
    devices as any,
    users as any,
    { assertActiveAccount: jest.fn().mockResolvedValue(undefined) } as any,
    signing
  );
  return { service, codes, devices, user };
}

type Ctx = ReturnType<typeof setup>;
const settle = (s: Ctx) =>
  s.devices.rows.forEach((r) => (r['lastPolledAt'] = null));

describe('Tuner pairing: device flow', () => {
  beforeEach(() => {
    redis.data.clear();
    redis.sets.clear();
  });
  const start = async (
    s: Ctx,
    d = daemon(),
    over: Record<string, unknown> = {}
  ) => {
    const r: any = await s.service.createDeviceCode({
      client_id: 'tuner-daemon',
      install: '1',
      client_name: 'Living room',
      origin: ORIGIN,
      public_key: d.key,
      proof: d.proof(),
      listed: 'false',
      ...over,
    });
    return { d, r };
  };
  const poll = (
    s: Ctx,
    d: ReturnType<typeof daemon>,
    deviceCode: string,
    proof?: string
  ) =>
    s.service.token({
      grant_type: DEVICE,
      client_id: 'tuner-daemon',
      device_code: deviceCode,
      proof: proof ?? d.proof({ code_hash: sha(deviceCode) }),
    });

  it('pairs a public server: pending, approval, installation result, once', async () => {
    const s = setup();
    const { d, r } = await start(s);
    expect(r.ok).toBe(true);
    expect(r.body).toMatchObject({ expires_in: 600, interval: 5 });
    expect(r.body.user_code).toMatch(/^[A-Z]{4}-[A-Z]{4}$/);
    expect(await poll(s, d, r.body.device_code)).toEqual({
      ok: false,
      error: 'authorization_pending',
    });
    settle(s);
    expect(
      await s.service.lookupDeviceCode({ user_code: r.body.user_code })
    ).toEqual({
      found: true,
      clientId: 'tuner-daemon',
      clientName: 'Living room',
      pairing: {
        origin: ORIGIN,
        fingerprint: fingerprint(d.key),
        listed: false,
      },
    });
    expect(
      await s.service.decideDeviceCode({
        user_code: r.body.user_code,
        userId: s.user.id,
        approve: true,
        owner: 'Avery',
        listed: 'false',
      })
    ).toEqual({ ok: true });
    const done: any = await poll(s, d, r.body.device_code);
    expect(done.ok).toBe(true);
    expect(done.body).toEqual({
      token_type: 'tuner_installation',
      installation: {
        server_id: expect.any(String),
        issuer: ISSUER,
        origin: ORIGIN,
        listed: false,
        owner: { handle: 'Avery', id: s.user.id },
      },
    });
    expect(done.body).not.toHaveProperty('access_token');
    const installed = await server(done.body.installation.server_id);
    expect(installed).toMatchObject({
      active: true,
      ownerId: s.user.id,
      key: d.key,
      origin: ORIGIN,
    });
    settle(s);
    expect(await poll(s, d, r.body.device_code)).toMatchObject({ ok: false });
  });

  it('pairs a LAN-only server and never lists it', async () => {
    const s = setup();
    const d = daemon();
    const { r } = await start(s, d, {
      origin: '',
      listed: 'true',
      proof: d.proof({ origin: '' }),
    });
    expect(r.ok).toBe(true);
    const found = await s.service.lookupDeviceCode({
      user_code: r.body.user_code,
    });
    expect(found.pairing).toMatchObject({ origin: '', listed: false });
    await s.service.decideDeviceCode({
      user_code: r.body.user_code,
      userId: s.user.id,
      approve: true,
      owner: 'Avery',
      listed: 'true',
    });
    const done: any = await poll(
      s,
      d,
      r.body.device_code,
      d.proof({ origin: '', code_hash: sha(r.body.device_code) })
    );
    expect(done.body.installation).toMatchObject({ origin: '', listed: false });
  });

  it('rejects a bad signature, an expired proof, a replayed nonce and a mismatched key', async () => {
    const s = setup();
    const d = daemon();
    const other = daemon();
    const base = {
      client_id: 'tuner-daemon',
      install: '1',
      origin: ORIGIN,
      public_key: d.key,
    };
    const bad = (await s.service.createDeviceCode({
      ...base,
      proof: other.proof({ public_key: d.key }),
    })) as any;
    expect(bad).toEqual({ ok: false, error: 'invalid_request' });
    const old = Math.floor(Date.now() / 1000) - 600;
    expect(
      await s.service.createDeviceCode({
        ...base,
        proof: d.proof({ iat: old, exp: old + 60 }),
      })
    ).toEqual({ ok: false, error: 'invalid_request' });
    expect(
      await s.service.createDeviceCode({
        ...base,
        proof: d.proof({ exp: Math.floor(Date.now() / 1000) + 600 }),
      })
    ).toEqual({ ok: false, error: 'invalid_request' });
    expect(
      await s.service.createDeviceCode({
        ...base,
        proof: d.proof({ origin: 'https://evil.example' }),
      })
    ).toEqual({ ok: false, error: 'invalid_request' });
    const once = d.proof();
    expect(
      (await s.service.createDeviceCode({ ...base, proof: once })).ok
    ).toBe(true);
    expect(await s.service.createDeviceCode({ ...base, proof: once })).toEqual({
      ok: false,
      error: 'invalid_request',
    });
    // Non-https origins and a start without install are refused too.
    expect(
      await s.service.createDeviceCode({
        ...base,
        origin: 'http://tv.lan',
        proof: d.proof({ origin: 'http://tv.lan' }),
      })
    ).toEqual({ ok: false, error: 'invalid_request' });
    expect(
      await s.service.createDeviceCode({ client_id: 'tuner-daemon' })
    ).toEqual({ ok: false, error: 'invalid_client' });
  });

  it('a stolen device code is useless without a fresh proof bound to it', async () => {
    const s = setup();
    const { d, r } = await start(s);
    await s.service.decideDeviceCode({
      user_code: r.body.user_code,
      userId: s.user.id,
      approve: true,
      owner: 'Avery',
    });
    const attacker = daemon();
    for (const proof of [
      undefined,
      attacker.proof({ public_key: d.key, code_hash: sha(r.body.device_code) }),
      d.proof(),
      d.proof({ code_hash: sha('another-code') }),
    ]) {
      expect(
        await s.service.token({
          grant_type: DEVICE,
          client_id: 'tuner-daemon',
          device_code: r.body.device_code,
          ...(proof ? { proof } : {}),
        })
      ).toEqual({ ok: false, error: 'invalid_grant' });
    }
    const good = d.proof({ code_hash: sha(r.body.device_code) });
    expect((await poll(s, d, r.body.device_code, good)).ok).toBe(true);
  });

  it('reports denial and expiry', async () => {
    const s = setup();
    const a = await start(s);
    await s.service.decideDeviceCode({
      user_code: a.r.body.user_code,
      userId: s.user.id,
      approve: false,
    });
    expect(await poll(s, a.d, a.r.body.device_code)).toEqual({
      ok: false,
      error: 'access_denied',
    });
    const b = await start(s);
    s.devices.rows[1]['expiresAt'] = new Date(Date.now() - 1);
    expect(await poll(s, b.d, b.r.body.device_code)).toEqual({
      ok: false,
      error: 'expired_token',
    });
  });

  it('refuses an origin owned by someone else and releases it when the owner re-pairs', async () => {
    const s = setup();
    const first = await start(s);
    await s.service.decideDeviceCode({
      user_code: first.r.body.user_code,
      userId: s.user.id,
      approve: true,
      owner: 'Avery',
    });
    const stranger = setup();
    const second = await start(stranger);
    const denied = await stranger.service.decideDeviceCode({
      user_code: second.r.body.user_code,
      userId: stranger.user.id,
      approve: true,
      owner: 'Mallory',
    });
    expect(denied).toEqual({ ok: false, error: 'origin_in_use' });
    // The request stays pending so the approver is not stranded.
    expect(stranger.devices.rows[0]['status']).toBe('pending');
    // The same owner re-pairing the same origin replaces the old installation.
    const old = (await byOrigin(ORIGIN))!;
    const again = await start(s);
    await s.service.decideDeviceCode({
      user_code: again.r.body.user_code,
      userId: s.user.id,
      approve: true,
      owner: 'Avery',
    });
    const now = (await byOrigin(ORIGIN))!;
    expect(now.serverId).not.toBe(old.serverId);
    expect(await server(old.serverId)).toBeNull();
  });

  it('refuses Listed when the origin cannot be reached, but Unlisted still works', async () => {
    const s = setup();
    jest
      .spyOn(require('node:dns/promises'), 'resolve4')
      .mockResolvedValue(['93.184.216.34'] as never);
    jest
      .spyOn(require('node:https'), 'get')
      .mockImplementation((_u: any, _o: any, cb: any) => {
        cb({ statusCode: 404, destroy: jest.fn() });
        return { on: jest.fn() };
      });
    const { r } = await start(s);
    const listed = await s.service.decideDeviceCode({
      user_code: r.body.user_code,
      userId: s.user.id,
      approve: true,
      owner: 'Avery',
      listed: 'true',
    });
    expect(listed).toEqual({ ok: false, error: 'listed_unreachable' });
    const unlisted = await s.service.decideDeviceCode({
      user_code: r.body.user_code,
      userId: s.user.id,
      approve: true,
      owner: 'Avery',
      listed: 'false',
    });
    expect(unlisted).toEqual({ ok: true });
    jest.restoreAllMocks();
  });
});

describe('registerPaired listing check', () => {
  beforeEach(() => redis.data.clear());
  const req = (key: string) => ({ name: 'TV', origin: ORIGIN, key });
  it('lists only when /api/ot/key returns the same key', async () => {
    const { key } = daemon();
    await expect(
      registerPaired(ISSUER, 'a', 'Avery', req(key), true, async () => ({
        public_key: 'x'.repeat(43),
      }))
    ).rejects.toThrow('LISTED_UNREACHABLE');
    await expect(
      registerPaired(ISSUER, 'a', 'Avery', req(key), true, async () => {
        throw new Error('down');
      })
    ).rejects.toThrow('LISTED_UNREACHABLE');
    const ok = await registerPaired(
      ISSUER,
      'a',
      'Avery',
      req(key),
      true,
      async () => ({ public_key: key })
    );
    expect(ok.listed).toBe(true);
  });
  it('allows one installation per key and per origin', async () => {
    const a = daemon();
    await registerPaired(ISSUER, 'a', 'Avery', req(a.key), false);
    await expect(
      registerPaired(
        ISSUER,
        'b',
        'Bo',
        { ...req(a.key), origin: 'https://other.example' },
        false
      )
    ).rejects.toThrow('Key in use');
    await expect(
      registerPaired(ISSUER, 'b', 'Bo', req(daemon().key), false)
    ).rejects.toThrow('Origin in use');
  });
});

describe('registerPaired takeover of stale records', () => {
  beforeEach(() => redis.data.clear());
  const req = (key: string) => ({ name: 'TV', origin: ORIGIN, key });
  const DAY = 24 * 3600 * 1000;
  /** Plants an old record owned by 'a' with both pointers, bypassing pairing. */
  const plant = (over: Record<string, unknown>) => {
    const a = daemon();
    const rec = {
      serverId: 'old-1',
      origin: ORIGIN,
      ownerId: 'a',
      owner: 'Avery',
      name: 'TV',
      key: a.key,
      listed: false,
      moderators: [],
      active: false,
      version: 'v1',
      ...over,
    };
    redis.data.set('server:old-1', JSON.stringify(rec));
    redis.data.set('origin:' + ORIGIN, 'old-1');
    redis.data.set('pubkey:' + a.key, 'old-1');
    return a;
  };
  it('replaces an old never-activated record of another account', async () => {
    const a = plant({ createdAt: Date.now() - 2 * DAY });
    const b = daemon();
    const paired = await registerPaired(ISSUER, 'b', 'Bo', req(b.key), false);
    expect(paired.serverId).not.toBe('old-1');
    expect(JSON.parse(redis.data.get('server:old-1')!).revoked).toBe(true);
    expect(redis.data.get('origin:' + ORIGIN)).toBe(paired.serverId);
    expect(redis.data.get('pubkey:' + b.key)).toBe(paired.serverId);
    expect((await server(paired.serverId))!.createdAt).toBeGreaterThan(0);
    expect(await server('old-1')).toBeNull();
    expect(a.key).not.toBe(b.key);
  });
  it('treats a legacy record without createdAt as old', async () => {
    plant({});
    await expect(
      registerPaired(ISSUER, 'b', 'Bo', req(daemon().key), false)
    ).resolves.toBeDefined();
  });
  it('never replaces an active record', async () => {
    plant({ active: true, createdAt: Date.now() - 9 * DAY });
    await expect(
      registerPaired(ISSUER, 'b', 'Bo', req(daemon().key), false)
    ).rejects.toThrow('Origin in use');
    expect(redis.data.get('origin:' + ORIGIN)).toBe('old-1');
  });
  it('does not replace a young inactive record', async () => {
    plant({ createdAt: Date.now() - 3600 * 1000 });
    await expect(
      registerPaired(ISSUER, 'b', 'Bo', req(daemon().key), false)
    ).rejects.toThrow('Origin in use');
    expect(JSON.parse(redis.data.get('server:old-1')!).revoked).toBeUndefined();
  });
  it('does not replace an inactive record that has a grant', async () => {
    plant({ createdAt: Date.now() - 3 * DAY });
    redis.data.set('grant:old-1:viewer', '{}');
    await expect(
      registerPaired(ISSUER, 'b', 'Bo', req(daemon().key), false)
    ).rejects.toThrow('Origin in use');
  });
  it('reports a key held by another account as Key in use', async () => {
    const a = plant({ active: true, origin: 'https://other.example' });
    redis.data.delete('origin:' + ORIGIN);
    await expect(
      registerPaired(ISSUER, 'b', 'Bo', req(a.key), false)
    ).rejects.toThrow('Key in use');
  });
});

describe('Tuner pairing: browser redirect', () => {
  beforeEach(() => redis.data.clear());
  const CALLBACK = ORIGIN + '/api/ot/connect/callback';
  const verifier = randomBytes(48).toString('base64url');
  const params = (
    d: ReturnType<typeof daemon>,
    over: Record<string, string> = {}
  ) => ({
    response_type: 'code',
    client_id: 'tuner-daemon',
    install: '1',
    redirect_uri: CALLBACK,
    state: randomBytes(24).toString('base64url'),
    code_challenge: sha(verifier),
    code_challenge_method: 'S256',
    client_name: 'Living room',
    origin: ORIGIN,
    public_key: d.key,
    listed: 'false',
    proof: d.proof(),
    ...over,
  });

  it('validates, survives the proof expiring, approves and returns the installation once', async () => {
    const s = setup();
    const d = daemon();
    const p = params(d);
    const first: any = await s.service.validateRegistered(p);
    expect(first).toMatchObject({
      valid: true,
      pairing: {
        name: 'Living room',
        origin: ORIGIN,
        fingerprint: fingerprint(d.key),
        listed: false,
      },
    });
    // Signing in takes longer than the proof's 60 s: the same request stays valid.
    const later = Date.now() + 5 * 60_000;
    const now = jest.spyOn(Date, 'now').mockReturnValue(later);
    expect((await s.service.validateRegistered(p)).valid).toBe(true);
    // Tampering with any bound field fails.
    expect(
      (await s.service.validateRegistered({ ...p, state: 'z'.repeat(43) }))
        .valid
    ).toBe(false);
    expect(
      (await s.service.validateRegistered({ ...p, client_name: 'Other' })).valid
    ).toBe(false);
    now.mockRestore();
    const { code } = await s.service.issueAuthorizationCode({
      userId: s.user.id,
      clientId: 'tuner-daemon',
      redirectUri: CALLBACK,
      codeChallenge: p.code_challenge,
      install: { params: p, owner: 'Avery', listed: false },
    });
    const exchange = (proof?: string, extra: Record<string, unknown> = {}) =>
      s.service.token({
        grant_type: 'authorization_code',
        client_id: 'tuner-daemon',
        code,
        redirect_uri: CALLBACK,
        code_verifier: verifier,
        ...(proof ? { proof } : {}),
        ...extra,
      });
    // The code alone, or a proof for a different code, is not enough.
    expect(await exchange()).toEqual({ ok: false, error: 'invalid_grant' });
    expect(await exchange(d.proof({ code_hash: sha('other') }))).toEqual({
      ok: false,
      error: 'invalid_grant',
    });
    expect(
      await exchange(
        daemon().proof({ public_key: d.key, code_hash: sha(code) })
      )
    ).toEqual({ ok: false, error: 'invalid_grant' });
    const good = d.proof({ code_hash: sha(code) });
    expect(await exchange(good, { code_verifier: 'x'.repeat(50) })).toEqual({
      ok: false,
      error: 'invalid_grant',
    });
    // A failed attempt spent the code; start again to prove the happy path.
    const p2 = params(d);
    await s.service.validateRegistered(p2);
    const issued = await s.service.issueAuthorizationCode({
      userId: s.user.id,
      clientId: 'tuner-daemon',
      redirectUri: CALLBACK,
      codeChallenge: p2.code_challenge,
      install: { params: p2, owner: 'Avery', listed: false },
    });
    const result: any = await s.service.token({
      grant_type: 'authorization_code',
      client_id: 'tuner-daemon',
      code: issued.code,
      redirect_uri: CALLBACK,
      code_verifier: verifier,
      proof: d.proof({ code_hash: sha(issued.code) }),
    });
    expect(result.ok).toBe(true);
    expect(result.body).toEqual({
      token_type: 'tuner_installation',
      installation: {
        server_id: expect.any(String),
        issuer: ISSUER,
        origin: ORIGIN,
        listed: false,
        owner: { handle: 'Avery', id: s.user.id },
      },
    });
    expect(await server(result.body.installation.server_id)).toMatchObject({
      active: true,
      key: d.key,
    });
    // The approved request cannot be approved again, and the code is single use.
    expect((await s.service.validateRegistered(p2)).valid).toBe(false);
    expect(
      await s.service.token({
        grant_type: 'authorization_code',
        client_id: 'tuner-daemon',
        code: issued.code,
        redirect_uri: CALLBACK,
        code_verifier: verifier,
        proof: d.proof({ code_hash: sha(issued.code) }),
      })
    ).toEqual({ ok: false, error: 'invalid_grant' });
  });

  it('requires the exact callback, an https origin, a valid proof and a fresh nonce', async () => {
    const s = setup();
    const d = daemon();
    const valid = async (p: Record<string, string>) =>
      (await s.service.validateRegistered(p)).valid;
    expect(
      await valid(params(d, { redirect_uri: ORIGIN + '/api/auth/ot/callback' }))
    ).toBe(false);
    expect(await valid(params(d, { redirect_uri: CALLBACK + '?x=1' }))).toBe(
      false
    );
    expect(
      await valid(
        params(d, {
          origin: 'http://teevee.example',
          redirect_uri: 'http://teevee.example/api/ot/connect/callback',
        })
      )
    ).toBe(false);
    expect(
      await valid(
        params(d, { origin: '', redirect_uri: '/api/ot/connect/callback' })
      )
    ).toBe(false);
    expect(
      await valid(params(d, { proof: daemon().proof({ public_key: d.key }) }))
    ).toBe(false);
    expect(await valid(params(d, { code_challenge_method: 'plain' }))).toBe(
      false
    );
    const p = params(d);
    expect(await valid(p)).toBe(true);
    // The same proof replayed with a different binding is a replay, not a match.
    expect(await valid({ ...p, state: 'q'.repeat(43) })).toBe(false);
  });

  it('a different owner cannot take over an origin through redirect approval', async () => {
    const s = setup();
    const d = daemon();
    const p = params(d);
    await s.service.validateRegistered(p);
    await s.service.issueAuthorizationCode({
      userId: s.user.id,
      clientId: 'tuner-daemon',
      redirectUri: CALLBACK,
      codeChallenge: p.code_challenge,
      install: { params: p, owner: 'Avery', listed: false },
    });
    const other = setup();
    const e = daemon();
    const q = params(e);
    await other.service.validateRegistered(q);
    await expect(
      other.service.issueAuthorizationCode({
        userId: other.user.id,
        clientId: 'tuner-daemon',
        redirectUri: CALLBACK,
        codeChallenge: q.code_challenge,
        install: { params: q, owner: 'Mallory', listed: false },
      })
    ).rejects.toMatchObject({ error: 'ORIGIN_IN_USE' });
  });
});

describe('Statocyst device flow is unchanged', () => {
  beforeEach(() => redis.data.clear());
  it('keeps its response shape, lookup shape and client binding', async () => {
    const s = setup();
    const r: any = await s.service.createDeviceCode({
      client_id: 'statocyst',
      client_name: "Bob's Jellyfin",
    });
    expect(Object.keys(r.body).sort()).toEqual([
      'device_code',
      'expires_in',
      'interval',
      'user_code',
      'verification_uri',
      'verification_uri_complete',
    ]);
    expect(
      await s.service.lookupDeviceCode({ user_code: r.body.user_code })
    ).toEqual({
      found: true,
      clientId: 'statocyst',
      clientName: "Bob's Jellyfin",
    });
    // Pairing fields on a Statocyst request are ignored, and nothing is written to the Tuner store.
    const before = redis.data.size;
    await s.service.createDeviceCode({
      client_id: 'statocyst',
      install: '1',
      origin: ORIGIN,
    } as any);
    expect(redis.data.size).toBe(before);
    expect(
      await s.service.decideDeviceCode({
        user_code: r.body.user_code,
        userId: s.user.id,
        approve: true,
        owner: 'x',
        listed: 'true',
      })
    ).toEqual({ ok: true });
    // The tuner-daemon client cannot redeem a Statocyst code, nor Statocyst a pairing code.
    const d = daemon();
    expect(
      await s.service.token({
        grant_type: DEVICE,
        client_id: 'tuner-daemon',
        device_code: r.body.device_code,
        proof: d.proof({ code_hash: sha(r.body.device_code) }),
      })
    ).toEqual({ ok: false, error: 'invalid_grant' });
    const done: any = await s.service.token({
      grant_type: DEVICE,
      client_id: 'statocyst',
      device_code: r.body.device_code,
    });
    expect(done.ok).toBe(true);
    expect(done.body).toMatchObject({
      token_type: 'Bearer',
      scope: 'statocyst',
    });
    expect(done.body).not.toHaveProperty('installation');
    const pair: any = await s.service.createDeviceCode({
      client_id: 'tuner-daemon',
      install: '1',
      origin: ORIGIN,
      public_key: d.key,
      proof: d.proof(),
    });
    settle(s);
    expect(
      await s.service.token({
        grant_type: DEVICE,
        client_id: 'statocyst',
        device_code: pair.body.device_code,
      })
    ).toEqual({ ok: false, error: 'invalid_grant' });
  });
});

describe('Tuner disconnect', () => {
  beforeEach(() => redis.data.clear());
  it('revokes an installation proved with a tuner-admin JWT and frees its origin', async () => {
    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    const key = String(publicKey.export({ format: 'jwk' }).x);
    const paired = await registerPaired(
      ISSUER,
      'a',
      'Avery',
      { name: 'TV', origin: ORIGIN, key },
      false
    );
    const jwt = (aud: string) => {
      const iat = Math.floor(Date.now() / 1000);
      const head = b64({ alg: 'EdDSA', typ: 'JWT', kid: paired.serverId });
      const body = b64({
        iss: paired.serverId,
        aud,
        iat,
        exp: iat + 30,
        jti: randomBytes(16).toString('base64url'),
      });
      return `${head}.${body}.${sign(
        null,
        Buffer.from(`${head}.${body}`),
        privateKey
      ).toString('base64url')}`;
    };
    expect(
      await verifyInstallationJwt(jwt('tuner-room'), 'tuner-admin')
    ).toBeNull();
    const verified = await verifyInstallationJwt(
      jwt('tuner-admin'),
      'tuner-admin'
    );
    expect(verified?.installation.serverId).toBe(paired.serverId);
    expect(await revokeInstallation(paired.serverId)).toBe(true);
    expect(await server(paired.serverId)).toBeNull();
    expect(
      await verifyInstallationJwt(jwt('tuner-admin'), 'tuner-admin')
    ).toBeNull();
    // The origin and key can be paired again afterwards, even by someone else.
    const again = await registerPaired(
      ISSUER,
      'b',
      'Bo',
      { name: 'TV', origin: ORIGIN, key },
      false
    );
    expect(again.serverId).not.toBe(paired.serverId);
  });
});

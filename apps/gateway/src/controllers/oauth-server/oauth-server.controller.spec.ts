import { ConfigService } from '@nestjs/config';
import { AuthCommands } from '@optimistic-tanuki/constants';
import { of, throwError } from 'rxjs';
import {
  generateThemeResponsiveColors,
  getPersonalityById,
  renderOAuthClientTheme,
  STATOCYST_PRIMARY_COLOR,
} from '@optimistic-tanuki/theme-models';
import { OAuthServerController } from './oauth-server.controller';
import { errorPage } from './oauth-server-pages';
import { OAuthServerSigner } from './oauth-server-signer';

/** The Listed choice is only submitted when it sits inside the form. */
const LISTED_IN_FORM = /<form(?:(?!<\/form>)[\s\S])*<select[^>]* name="listed"/;

const SECRET = 'test-secret';
const REDIRECT = 'https://play.statocyst.app/auth/callback';
const params = {
  response_type: 'code',
  client_id: 'statocyst',
  redirect_uri: REDIRECT,
  code_challenge: 'c'.repeat(43),
  code_challenge_method: 'S256',
  state: 'st&te=1',
};

function fakeRes() {
  const res: any = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    cookies: {} as Record<string, any>,
    cleared: [] as string[],
    body: undefined as unknown,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    set(h: any, v?: string) {
      Object.assign(res.headers, typeof h === 'string' ? { [h]: v } : h);
      return res;
    },
    location(url: string) {
      res.headers['Location'] = url;
      return res;
    },
    cookie(name: string, value: string, opts: any) {
      res.cookies[name] = { value, opts };
      return res;
    },
    clearCookie(name: string) {
      res.cleared.push(name);
      return res;
    },
    send(b?: unknown) {
      res.body = b;
      return res;
    },
  };
  return res;
}

interface BootstrapDouble {
  ensureAppProfile: jest.Mock;
}
interface RegisterDouble {
  register: jest.Mock;
}
const TOKEN = 'T'.repeat(43);
const REGISTRY = {
  apps: [
    {
      appId: 'statocyst',
      name: 'Statocyst',
      uiBaseUrl: 'https://play.statocyst.app',
      authEmail: { enabled: true, from: 'no-reply@statocyst.app' },
    },
  ],
};

function setup(handler?: (cmd: string, payload: any) => any) {
  const sent: Array<{ cmd: string; payload: any }> = [];
  const defaults = (cmd: string, p: any) => {
    switch (cmd) {
      case AuthCommands.OAuthServerValidateAuthorize:
        if (p.client_id !== 'statocyst' || p.redirect_uri !== REDIRECT)
          return { valid: false, clientError: true, reason: 'bad client' };
        if (p.code_challenge_method !== 'S256')
          return { valid: false, redirectError: 'invalid_request' };
        return { valid: true };
      case AuthCommands.OAuthServerIssueCode:
        return { code: 'the-code' };
      case AuthCommands.OAuthServerPasswordStep:
        return { userId: 'user-1', mfaRequired: false };
      case AuthCommands.OAuthServerMfaStep:
        return { userId: p.userId };
      case AuthCommands.OAuthServerToken:
        return { ok: true, body: { access_token: 'a' } };
      case AuthCommands.OAuthServerJwks:
        return { keys: [] };
      default:
        return { ok: true };
    }
  };
  const client: any = {
    send: jest.fn((pattern: { cmd: string }, payload: any) => {
      sent.push({ cmd: pattern.cmd, payload });
      const out = handler?.(pattern.cmd, payload);
      if (out instanceof Error) return throwError(() => out);
      return of(out !== undefined ? out : defaults(pattern.cmd, payload));
    }),
  };
  const config = {
    get: (k: string) => (k === 'auth.jwtSecret' ? SECRET : undefined),
  };
  const bootstrap: BootstrapDouble = {
    ensureAppProfile: jest.fn(() => Promise.resolve({ id: 'p1' })),
  };
  const registerBootstrap: RegisterDouble = {
    register: jest.fn(() =>
      Promise.resolve({ data: { user: { id: 'u9', emailVerifiedAt: null } } })
    ),
  };
  const social = {
    send: jest.fn(() => of({ id: 'p1', name: 'Avery', hidden: [] })),
  };
  const controller = new OAuthServerController(
    client,
    config as unknown as ConfigService,
    bootstrap as unknown as ConstructorParameters<
      typeof OAuthServerController
    >[2],
    registerBootstrap as unknown as ConstructorParameters<
      typeof OAuthServerController
    >[3],
    REGISTRY as unknown as ConstructorParameters<
      typeof OAuthServerController
    >[4],
    social as unknown as ConstructorParameters<typeof OAuthServerController>[5]
  );
  const signer = new OAuthServerSigner(SECRET);
  return {
    controller,
    client,
    sent,
    signer,
    bootstrap,
    registerBootstrap,
    social,
  };
}

const req = (extra: any = {}) =>
  ({ cookies: {}, secure: true, get: () => undefined, ...extra } as any);
const location = (res: any) =>
  new URL(res.headers['Location'], 'https://ot.test');

describe('OAuthServerController /authorize', () => {
  it('rejects bare hosted forms before sending an empty request to authentication', async () => {
    const { controller, sent } = setup();
    for (const method of ['loginForm', 'registerForm'] as const) {
      const res = fakeRes();
      await controller[method]({}, req(), res);
      expect(res.statusCode).toBe(400);
      expect(res.headers['Location']).toBeUndefined();
      expect(res.body).toContain('Start sign-in from your app.');
    }
    expect(sent).toHaveLength(0);
  });
  it('returns a 400 page and never redirects for an unknown client or unregistered redirect', async () => {
    for (const bad of [
      { ...params, client_id: 'x' },
      { ...params, redirect_uri: 'https://evil.example/cb' },
    ]) {
      const { controller, sent } = setup();
      const res = fakeRes();
      await controller.authorize(bad, req(), res);
      expect(res.statusCode).toBe(400);
      expect(res.headers['Location']).toBeUndefined();
      expect(res.headers['Content-Type']).toContain('text/html');
      expect(
        sent.some((s) => s.cmd === AuthCommands.OAuthServerIssueCode)
      ).toBe(false);
    }
  });
  it('reports protocol errors to the validated redirect with state', async () => {
    const { controller } = setup();
    const res = fakeRes();
    await controller.authorize(
      { ...params, code_challenge_method: 'plain' },
      req(),
      res
    );
    expect(res.statusCode).toBe(302);
    const loc = location(res);
    expect(loc.origin + loc.pathname).toBe(REDIRECT);
    expect(loc.searchParams.get('error')).toBe('invalid_request');
    expect(loc.searchParams.get('state')).toBe('st&te=1');
  });
  it('sends an unauthenticated user to the hosted login, preserving the request', async () => {
    const { controller } = setup();
    const res = fakeRes();
    await controller.authorize(params, req(), res);
    expect(res.statusCode).toBe(302);
    const loc = location(res);
    expect(loc.pathname).toBe('/api/oauth/login');
    expect(loc.searchParams.get('redirect_uri')).toBe(REDIRECT);
    expect(loc.searchParams.get('state')).toBe('st&te=1');
  });
  it('issues a code for a signed-in browser session and redirects with state', async () => {
    const { controller, signer, sent } = setup();
    const res = fakeRes();
    const cookie = signer.sign('session', 'user-1', 60_000);
    await controller.authorize(
      params,
      req({ cookies: { ot_oauth_sid: cookie } }),
      res
    );
    const loc = location(res);
    expect(loc.origin + loc.pathname).toBe(REDIRECT);
    expect(loc.searchParams.get('code')).toBe('the-code');
    expect(loc.searchParams.get('state')).toBe('st&te=1');
    expect(
      sent.find((s) => s.cmd === AuthCommands.OAuthServerIssueCode)?.payload
    ).toMatchObject({
      userId: 'user-1',
      clientId: 'statocyst',
      redirectUri: REDIRECT,
      codeChallenge: params.code_challenge,
    });
  });
  it('ignores a forged or expired session cookie', async () => {
    const { controller, signer } = setup();
    for (const cookie of [
      signer.sign('session', 'user-1', -1000),
      signer.sign('mfa-ticket', 'user-1', 60_000), // wrong purpose
      'garbage.value',
    ]) {
      const res = fakeRes();
      await controller.authorize(
        params,
        req({ cookies: { ot_oauth_sid: cookie } }),
        res
      );
      expect(location(res).pathname).toBe('/api/oauth/login');
    }
  });
  it('falls back to login when the session user can no longer get a code', async () => {
    const { controller, signer } = setup((cmd) =>
      cmd === AuthCommands.OAuthServerIssueCode ? new Error('gone') : undefined
    );
    const res = fakeRes();
    await controller.authorize(
      params,
      req({
        cookies: { ot_oauth_sid: signer.sign('session', 'user-1', 60_000) },
      }),
      res
    );
    expect(location(res).pathname).toBe('/api/oauth/login');
    expect(res.cleared).toContain('ot_oauth_sid');
  });
});

describe('OAuthServerController /login', () => {
  const csrf = 'csrf-token';
  const post = (
    c: OAuthServerController,
    body: any,
    cookies: any = { ot_oauth_csrf: csrf }
  ) => {
    const res = fakeRes();
    return c.loginSubmit(params, body, req({ cookies }), res).then(() => res);
  };

  it('renders the form with a CSRF cookie that matches the hidden field', async () => {
    const { controller } = setup();
    const res = fakeRes();
    await controller.loginForm(params, req(), res);
    expect(res.statusCode).toBe(200);
    const token = res.cookies['ot_oauth_csrf'].value;
    expect(res.body).toContain(`name="csrf" value="${token}"`);
    expect(res.cookies['ot_oauth_csrf'].opts).toMatchObject({
      httpOnly: true,
      sameSite: 'lax',
      secure: true,
    });
    expect(res.headers['Content-Security-Policy']).not.toContain('form-action');
    expect(res.headers['Cache-Control']).toBe('no-store');
    // `no-referrer` makes Chrome send `Origin: null` on the form's POST, which
    // the gateway's cross-site mutation guard rejects with a 403.
    expect(res.headers['Referrer-Policy']).toBe('same-origin');
    expect(res.body).toContain('<meta name="referrer" content="same-origin">');
    expect(res.body).not.toContain('no-referrer');
  });
  it('escapes request values rendered into the page', async () => {
    const { controller } = setup();
    const res = fakeRes();
    await controller.loginForm(
      { ...params, state: '"><script>alert(1)</script>' },
      req(),
      res
    );
    expect(res.body).not.toContain('<script>alert');
  });
  it('does not render a form for a bad client', async () => {
    const { controller } = setup();
    const res = fakeRes();
    await controller.loginForm({ ...params, client_id: 'x' }, req(), res);
    expect(res.statusCode).toBe(400);
  });
  it('rejects a POST without a matching CSRF token and never calls the auth service', async () => {
    const { controller, sent } = setup();
    for (const [body, cookies] of [
      [
        { step: 'password', email: 'a@b.c', password: 'pw' },
        { ot_oauth_csrf: csrf },
      ],
      [
        { csrf: 'other', step: 'password', email: 'a@b.c', password: 'pw' },
        { ot_oauth_csrf: csrf },
      ],
      [{ csrf, step: 'password', email: 'a@b.c', password: 'pw' }, {}],
    ] as const) {
      const res = await post(controller, body, cookies);
      expect(res.statusCode).toBe(403);
    }
    expect(
      sent.some((s) => s.cmd === AuthCommands.OAuthServerPasswordStep)
    ).toBe(false);
  });
  it('signs in without MFA: sets the session cookie and returns to authorize', async () => {
    const { controller, signer } = setup();
    const res = await post(controller, {
      csrf,
      step: 'password',
      email: 'a@b.c',
      password: 'pw',
    });
    expect(res.statusCode).toBe(303);
    const loc = location(res);
    expect(loc.pathname).toBe('/api/oauth/authorize');
    expect(loc.searchParams.get('code_challenge')).toBe(params.code_challenge);
    const cookie = res.cookies['ot_oauth_sid'];
    expect(signer.verify('session', cookie.value)).toBe('user-1');
    expect(cookie.opts).toMatchObject({
      httpOnly: true,
      sameSite: 'lax',
      path: '/api/oauth',
    });
  });
  it('asks for a TOTP code when MFA is enabled, and only completes after it verifies', async () => {
    const { controller, signer, sent } = setup((cmd) =>
      cmd === AuthCommands.OAuthServerPasswordStep
        ? { userId: 'user-2', mfaRequired: true }
        : undefined
    );
    const step1 = await post(controller, {
      csrf,
      step: 'password',
      email: 'a@b.c',
      password: 'pw',
    });
    expect(step1.statusCode).toBe(200);
    expect(step1.cookies['ot_oauth_sid']).toBeUndefined();
    expect(step1.body).toContain('name="code"');
    const ticket = /name="ticket" value="([^"]+)"/.exec(
      step1.body as string
    )![1];
    expect(signer.verify('mfa-ticket', ticket)).toBe('user-2');

    const step2 = await post(
      controller,
      {
        csrf: step1.cookies['ot_oauth_csrf'].value,
        step: 'mfa',
        ticket,
        code: '123456',
      },
      { ot_oauth_csrf: step1.cookies['ot_oauth_csrf'].value }
    );
    expect(step2.statusCode).toBe(303);
    expect(signer.verify('session', step2.cookies['ot_oauth_sid'].value)).toBe(
      'user-2'
    );
    expect(
      sent.find((s) => s.cmd === AuthCommands.OAuthServerMfaStep)?.payload
    ).toEqual({ userId: 'user-2', token: '123456' });
  });
  it('rejects a wrong TOTP code and a forged ticket', async () => {
    const { controller, signer } = setup((cmd) =>
      cmd === AuthCommands.OAuthServerMfaStep
        ? new Error('Invalid MFA token')
        : undefined
    );
    const good = signer.sign('mfa-ticket', 'user-2', 60_000);
    const wrong = await post(controller, {
      csrf,
      step: 'mfa',
      ticket: good,
      code: '000000',
    });
    expect(wrong.statusCode).toBe(401);
    expect(wrong.cookies['ot_oauth_sid']).toBeUndefined();
    const forged = await post(controller, {
      csrf,
      step: 'mfa',
      ticket: signer.sign('session', 'user-2', 60_000),
      code: '123456',
    });
    expect(forged.statusCode).toBe(401);
    expect(forged.cookies['ot_oauth_sid']).toBeUndefined();
  });
  it('gives a generic message for a bad password', async () => {
    const { controller } = setup((cmd) =>
      cmd === AuthCommands.OAuthServerPasswordStep
        ? new Error('Invalid credentials')
        : undefined
    );
    const res = await post(controller, {
      csrf,
      step: 'password',
      email: 'a@b.c',
      password: 'bad',
    });
    expect(res.statusCode).toBe(401);
    expect(res.body).toContain('Sign-in failed');
    expect(res.cookies['ot_oauth_sid']).toBeUndefined();
  });
  it('is rate limited with the gateway login throttle', () => {
    const meta = Reflect.getMetadata(
      'THROTTLER:LIMITlong',
      OAuthServerController.prototype.loginSubmit
    );
    expect(meta).toBe(10);
  });
});

describe('OAuthServerController device authorization', () => {
  const csrf = 'csrf-token';
  const session = (c: any) => ({
    ot_oauth_sid: c.signer.sign('session', 'user-1', 60_000),
  });
  const handler = (cmd: string, p: any) => {
    if (cmd === AuthCommands.OAuthServerDeviceLookup) {
      return p.user_code === 'ABCD-EFGH'
        ? { found: true, clientName: "<b>Bob's</b> box" }
        : { found: false };
    }
    if (cmd === AuthCommands.OAuthServerDeviceDecide) {
      return { ok: p.user_code === 'ABCD-EFGH' };
    }
    if (cmd === AuthCommands.OAuthServerDeviceCode) {
      return p.client_id === 'statocyst'
        ? { ok: true, body: { device_code: 'd', user_code: 'ABCD-EFGH' } }
        : { ok: false, error: 'invalid_client' };
    }
    return undefined;
  };

  it('POST device/code passes only client_id and client_name and sets no-store', async () => {
    const c = setup(handler);
    const res = fakeRes();
    const out = await c.controller.deviceCode(
      { client_id: 'statocyst', client_name: 'Box', junk: 1 },
      res
    );
    expect(out).toMatchObject({ user_code: 'ABCD-EFGH' });
    expect(res.headers['Cache-Control']).toBe('no-store');
    expect(
      c.sent.find((x) => x.cmd === AuthCommands.OAuthServerDeviceCode)?.payload
    ).toEqual({ client_id: 'statocyst', client_name: 'Box' });
    const bad = fakeRes();
    expect(await c.controller.deviceCode({ client_id: 'x' }, bad)).toEqual({
      error: 'invalid_client',
    });
    expect(bad.statusCode).toBe(400);
  });

  it('sends a signed-out visitor through the login page and back', async () => {
    const c = setup(handler);
    const res = fakeRes();
    await c.controller.deviceForm({ user_code: 'ABCD-EFGH' }, req(), res);
    expect(res.statusCode).toBe(302);
    const loc = location(res);
    expect(loc.pathname).toBe('/api/oauth/login');
    expect(loc.searchParams.get('return')).toBe(
      '/api/oauth/device?user_code=ABCD-EFGH'
    );
  });

  it('login with a return renders without authorize params and returns to the device page', async () => {
    const ret = '/api/oauth/device?user_code=ABCD-EFGH';
    const c = setup();
    const form = fakeRes();
    await c.controller.loginForm({ return: ret }, req(), form);
    expect(form.statusCode).toBe(200);
    expect(form.body).toContain('approve a device');
    const res = fakeRes();
    await c.controller.loginSubmit(
      { return: ret },
      { csrf, step: 'password', email: 'a@b.c', password: 'pw' },
      req({ cookies: { ot_oauth_csrf: csrf } }),
      res
    );
    expect(res.statusCode).toBe(303);
    expect(res.headers['Location']).toBe(ret);
    expect(res.cookies['ot_oauth_sid']).toBeDefined();
  });

  it('refuses an open-redirect return value', async () => {
    for (const ret of [
      'https://evil.example/',
      '//evil.example',
      '/api/oauth/device/../../x',
      '/api/oauth/authorize?x=1',
    ]) {
      const c = setup();
      const res = fakeRes();
      await c.controller.loginSubmit(
        { return: ret },
        { csrf, email: 'a@b.c', password: 'pw' },
        req({ cookies: { ot_oauth_csrf: csrf } }),
        res
      );
      // Falls back to authorize validation, which fails without client params.
      expect(res.statusCode).toBe(400);
      expect(res.cookies['ot_oauth_sid']).toBeUndefined();
    }
  });

  it('shows the confirm page with an escaped client name and CSRF token', async () => {
    const c = setup(handler);
    const res = fakeRes();
    await c.controller.deviceForm(
      { user_code: 'ABCD-EFGH' },
      req({ cookies: session(c) }),
      res
    );
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('Approve Jellyfin server');
    expect(res.body).toContain('&lt;b&gt;Bob&#39;s&lt;/b&gt; box');
    expect(res.body).not.toContain('<b>Bob');
    expect(res.body).toContain(
      `name="csrf" value="${res.cookies['ot_oauth_csrf'].value}"`
    );
    expect(res.body).toContain('value="approve"');
    expect(res.body).toContain('value="deny"');
    expect(res.headers['Content-Security-Policy']).toContain(
      "default-src 'none'"
    );
  });

  it('shows the code-entry form with no code, and a 404 for an unknown code', async () => {
    const c = setup(handler);
    const entry = fakeRes();
    await c.controller.deviceForm({}, req({ cookies: session(c) }), entry);
    expect(entry.body).toContain('name="user_code"');
    const miss = fakeRes();
    await c.controller.deviceForm(
      { user_code: 'ZZZZ-ZZZZ' },
      req({ cookies: session(c) }),
      miss
    );
    expect(miss.statusCode).toBe(404);
    expect(miss.body).toContain('not recognised');
  });

  const submit = (c: ReturnType<typeof setup>, body: any, cookies?: any) => {
    const res = fakeRes();
    return c.controller
      .deviceSubmit(
        body,
        req({ cookies: cookies ?? { ...session(c), ot_oauth_csrf: csrf } }),
        res
      )
      .then(() => res);
  };
  const decides = (c: ReturnType<typeof setup>) =>
    c.sent.filter((x) => x.cmd === AuthCommands.OAuthServerDeviceDecide);

  it('code entry moves to the confirm page without deciding anything', async () => {
    const c = setup(handler);
    const res = await submit(c, { csrf, user_code: 'ABCD-EFGH' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('Approve');
    expect(decides(c)).toHaveLength(0);
  });

  it('approve and deny call the auth service as the signed-in user', async () => {
    for (const decision of ['approve', 'deny']) {
      const c = setup(handler);
      const res = await submit(c, { csrf, user_code: 'ABCD-EFGH', decision });
      expect(res.statusCode).toBe(200);
      expect(res.body).toContain(
        decision === 'approve' ? 'Approved' : 'Denied'
      );
      expect(decides(c)[0].payload).toEqual({
        user_code: 'ABCD-EFGH',
        userId: 'user-1',
        approve: decision === 'approve',
      });
    }
  });

  it('reports a stale or already-used code', async () => {
    const c = setup(handler);
    const res = await submit(c, {
      csrf,
      user_code: 'ZZZZ-ZZZZ',
      decision: 'approve',
    });
    expect(res.statusCode).toBe(400);
  });

  it('rejects POSTs without a matching CSRF token and never decides', async () => {
    const c = setup(handler);
    for (const [body, cookies] of [
      [{ user_code: 'ABCD-EFGH', decision: 'approve' }, undefined],
      [
        { csrf: 'other', user_code: 'ABCD-EFGH', decision: 'approve' },
        undefined,
      ],
      [{ csrf, user_code: 'ABCD-EFGH', decision: 'approve' }, session(c)],
    ] as const) {
      const res = await submit(c, body, cookies);
      expect(res.statusCode).toBe(403);
    }
    expect(decides(c)).toHaveLength(0);
  });

  it('POST without a session redirects to login and never decides', async () => {
    const c = setup(handler);
    const res = await submit(
      c,
      { csrf, user_code: 'ABCD-EFGH', decision: 'approve' },
      { ot_oauth_csrf: csrf }
    );
    expect(res.statusCode).toBe(302);
    expect(location(res).pathname).toBe('/api/oauth/login');
    expect(decides(c)).toHaveLength(0);
  });

  it('is rate limited', () => {
    for (const fn of [
      OAuthServerController.prototype.deviceSubmit,
      OAuthServerController.prototype.deviceCode,
    ]) {
      expect(Reflect.getMetadata('THROTTLER:LIMITlong', fn)).toBeGreaterThan(0);
    }
    expect(
      Reflect.getMetadata(
        'THROTTLER:LIMITlong',
        OAuthServerController.prototype.deviceSubmit
      )
    ).toBe(10);
  });

  it('device_code and pairing grants pass through /token', async () => {
    const c = setup((cmd, p) =>
      cmd === AuthCommands.OAuthServerToken
        ? p.grant_type.includes('device_code')
          ? { ok: false, error: 'authorization_pending' }
          : { ok: true, body: { pairing_assertion: 'x', refresh_token: 'r' } }
        : undefined
    );
    const pending = fakeRes();
    expect(
      await c.controller.token(
        { grant_type: 'urn:ietf:params:oauth:grant-type:device_code' },
        pending
      )
    ).toEqual({ error: 'authorization_pending' });
    expect(pending.statusCode).toBe(400);
    expect(
      await c.controller.token(
        { grant_type: 'urn:statocyst:params:oauth:grant-type:pairing' },
        fakeRes()
      )
    ).toEqual({ pairing_assertion: 'x', refresh_token: 'r' });
  });
});

describe('OAuthServerController new Statocyst grants', () => {
  it('passes jellyfin-assertion and vault-key bodies through', async () => {
    const c = setup((cmd, p) =>
      cmd === AuthCommands.OAuthServerToken
        ? p.grant_type.includes('vault-key')
          ? {
              ok: true,
              body: { vault_key: 'k', vault_key_id: 'v1', refresh_token: 'r' },
            }
          : { ok: true, body: { jellyfin_assertion: 'j', refresh_token: 'r' } }
        : undefined
    );
    expect(
      await c.controller.token(
        { grant_type: 'urn:statocyst:params:oauth:grant-type:vault-key' },
        fakeRes()
      )
    ).toEqual({ vault_key: 'k', vault_key_id: 'v1', refresh_token: 'r' });
    expect(
      await c.controller.token(
        {
          grant_type:
            'urn:statocyst:params:oauth:grant-type:jellyfin-assertion',
        },
        fakeRes()
      )
    ).toEqual({ jellyfin_assertion: 'j', refresh_token: 'r' });
  });

  it('maps temporarily_unavailable to 503', async () => {
    const c = setup(() => ({ ok: false, error: 'temporarily_unavailable' }));
    const res = fakeRes();
    expect(await c.controller.token({ grant_type: 'x' }, res)).toEqual({
      error: 'temporarily_unavailable',
    });
    expect(res.statusCode).toBe(503);
  });
});

describe('OAuthServerController token endpoints', () => {
  it('returns 200 JSON with no-store on success', async () => {
    const { controller } = setup();
    const res = fakeRes();
    expect(
      await controller.token({ grant_type: 'authorization_code' }, res)
    ).toEqual({ access_token: 'a' });
    expect(res.headers['Cache-Control']).toBe('no-store');
    expect(res.statusCode).toBe(200);
  });
  it('maps failures to 400 {error}', async () => {
    const { controller } = setup(() => ({ ok: false, error: 'invalid_grant' }));
    const res = fakeRes();
    expect(await controller.token({}, res)).toEqual({ error: 'invalid_grant' });
    expect(res.statusCode).toBe(400);
  });
  it('revoke always answers 200 {} even if the backend fails', async () => {
    const { controller } = setup(() => new Error('down'));
    expect(
      await controller.revoke({ token: 't', client_id: 'statocyst' })
    ).toEqual({});
  });
  it('serves the JWKS with a 5 minute public cache', async () => {
    const { controller } = setup();
    const res = fakeRes();
    expect(await controller.jwks(res)).toEqual({ keys: [] });
    expect(res.headers['Cache-Control']).toBe('public, max-age=300');
  });
});

describe('OAuthServerSigner', () => {
  it('round-trips, expires and is purpose-bound', () => {
    const s = new OAuthServerSigner('k');
    const t = s.sign('a', 'v', 1000, 0);
    expect(s.verify('a', t, 500)).toBe('v');
    expect(s.verify('a', t, 1500)).toBeNull();
    expect(s.verify('b', t, 500)).toBeNull();
    expect(new OAuthServerSigner('other').verify('a', t, 500)).toBeNull();
    expect(s.verify('a', t + 'x', 500)).toBeNull();
    expect(s.verify('a', undefined)).toBeNull();
  });
});

describe('OAuthServerController hosted page theme', () => {
  const render = async (clientId: string) => {
    const { controller } = setup();
    const res = fakeRes();
    await controller.loginForm({ ...params, client_id: clientId }, req(), res);
    return res;
  };

  it('themes statocyst from the pelagic personality and the Statocyst primary', async () => {
    const res = await render('statocyst');
    const pelagic = getPersonalityById('pelagic');
    if (!pelagic) throw new Error('pelagic personality missing');
    const light = generateThemeResponsiveColors(
      STATOCYST_PRIMARY_COLOR,
      pelagic.colorGeneration,
      'light',
      pelagic.contrast.minimumRatio
    );
    const dark = generateThemeResponsiveColors(
      STATOCYST_PRIMARY_COLOR,
      pelagic.colorGeneration,
      'dark',
      pelagic.contrast.minimumRatio
    );
    expect(res.body).toContain(`--background:${light.background}`);
    expect(res.body).toContain(`--surface:${light.surface}`);
    expect(res.body).toContain('@media (prefers-color-scheme:dark)');
    expect(res.body).toContain(`--background:${dark.background}`);
    expect(res.body).toContain('<span>Statocyst</span>');
    expect(res.body).toContain('Optimistic Tanuki account');
  });

  it('shows the Statocyst symbol, and an initial for clients without a logo', async () => {
    const statocyst = await render('statocyst');
    expect(statocyst.body).toContain('<img src="data:image/webp;base64,');
    expect(statocyst.headers['Content-Security-Policy']).toContain(
      'img-src data:;'
    );
    const other = errorPage(renderOAuthClientTheme('someone-else'), 'nope');
    expect(other).not.toContain('<img');
    expect(other).toContain('>O</text>');
  });

  it('falls back to the Optimistic Tanuki default for an unknown client', async () => {
    const statocyst = await render('statocyst');
    // Unknown clients are rejected by validate; render the page directly.
    const themed = renderOAuthClientTheme('someone-else');
    expect(themed.brand).toBe('Optimistic Tanuki');
    expect(themed.css).not.toEqual(renderOAuthClientTheme('statocyst').css);
    const html = errorPage(themed, 'nope');
    expect(html).toContain('<span>Optimistic Tanuki</span>');
    expect(html).not.toContain('<span>Statocyst</span>');
    expect(statocyst.body).not.toEqual(html);
  });

  it('only references theme variables and keeps the strict CSP and referrer policy', async () => {
    const res = await render('statocyst');
    // No literal colors outside the generated :root block.
    const afterRoot = String(res.body)
      .split('</style>')[0]
      .replace(/:root\{[^}]*\}/g, '')
      .replace(/@media \(prefers-color-scheme:dark\)\{\}/g, '');
    expect(afterRoot).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(res.headers['Content-Security-Policy']).not.toContain('script-src');
    expect(res.headers['Referrer-Policy']).toBe('same-origin');
    expect(res.body).toContain('<meta name="referrer" content="same-origin">');
  });
});

describe('OAuthServerController Statocyst profile', () => {
  const csrf = 'csrf-token';
  const submit = (
    c: OAuthServerController,
    queryParams: Record<string, string>,
    body: Record<string, string> = {
      csrf,
      step: 'password',
      email: 'a@b.c',
      password: 'pw',
    }
  ) => {
    const res = fakeRes();
    return c
      .loginSubmit(
        queryParams,
        body,
        req({ cookies: { ot_oauth_csrf: csrf } }),
        res
      )
      .then(() => res);
  };

  it('ensures a statocyst-scoped profile before establishing the session', async () => {
    const { controller, bootstrap } = setup();
    const res = await submit(controller, params);
    expect(bootstrap.ensureAppProfile).toHaveBeenCalledWith(
      'user-1',
      'statocyst'
    );
    expect(res.statusCode).toBe(303);
    expect(res.cookies['ot_oauth_sid']).toBeDefined();
  });

  it('does not sign in when the profile cannot be created', async () => {
    const { controller, bootstrap } = setup();
    bootstrap.ensureAppProfile.mockRejectedValueOnce(new Error('boom'));
    const res = await submit(controller, params);
    expect(res.statusCode).toBe(500);
    expect(res.cookies['ot_oauth_sid']).toBeUndefined();
  });

  it('does not create a profile for the device approval sign-in', async () => {
    const { controller, bootstrap } = setup();
    const res = await submit(controller, {
      return: '/api/oauth/device?user_code=ABCD-EFGH',
    });
    expect(res.statusCode).toBe(303);
    expect(bootstrap.ensureAppProfile).not.toHaveBeenCalled();
  });

  it('seeds the profile after a successful MFA step too', async () => {
    const { controller, bootstrap, signer } = setup();
    const ticket = signer.sign('mfa-ticket', 'user-1', 60_000);
    const res = await submit(controller, params, {
      csrf,
      step: 'mfa',
      ticket,
      code: '123456',
    });
    expect(res.statusCode).toBe(303);
    expect(bootstrap.ensureAppProfile).toHaveBeenCalledWith(
      'user-1',
      'statocyst'
    );
  });
});

describe('OAuthServerController hosted Statocyst sign-up', () => {
  const adult = '1990-01-01';
  const form = (csrf: string, extra: Record<string, unknown> = {}) => ({
    csrf,
    fn: 'Ada',
    ln: 'Lovelace',
    email: 'Ada@Example.com',
    password: 'pw-12345678',
    confirm: 'pw-12345678',
    dateOfBirth: adult,
    ...extra,
  });
  const withCsrf = { cookies: { ot_oauth_csrf: 'csrf-1' } };

  it('GET register sets a CSRF cookie and links back to sign-in', async () => {
    const { controller } = setup();
    const res = fakeRes();
    await controller.registerForm(params, req(), res);
    expect(res.statusCode).toBe(200);
    expect(res.cookies['ot_oauth_csrf']).toBeDefined();
    expect(res.headers['Cache-Control']).toBe('no-store');
    expect(String(res.body)).toContain('/api/oauth/login?');
  });

  it('rejects an unregistered redirect and non-Statocyst clients', async () => {
    const { controller } = setup();
    const res = fakeRes();
    await controller.registerForm(
      { ...params, redirect_uri: 'https://evil.example/cb' },
      req(),
      res
    );
    expect(res.statusCode).toBe(400);
  });

  it('POST register refuses a missing or wrong CSRF token', async () => {
    const { controller, registerBootstrap } = setup();
    const res = fakeRes();
    await controller.registerSubmit(params, form('nope'), req(withCsrf), res);
    expect(res.statusCode).toBe(403);
    expect(registerBootstrap.register).not.toHaveBeenCalled();
  });

  it('refuses under 13 and does not create anything', async () => {
    const { controller, registerBootstrap } = setup();
    const res = fakeRes();
    const year = new Date().getFullYear() - 10;
    await controller.registerSubmit(
      params,
      form('csrf-1', { dateOfBirth: `${year}-01-01` }),
      req(withCsrf),
      res
    );
    expect(res.statusCode).toBe(403);
    expect(registerBootstrap.register).not.toHaveBeenCalled();
  });

  it('gives a teen the guardian outcome and sends no email', async () => {
    const { controller, registerBootstrap, sent } = setup();
    const res = fakeRes();
    const year = new Date().getFullYear() - 15;
    await controller.registerSubmit(
      params,
      form('csrf-1', { dateOfBirth: `${year}-01-01` }),
      req(withCsrf),
      res
    );
    expect(res.statusCode).toBe(403);
    expect(String(res.body)).toContain('parent or guardian');
    expect(registerBootstrap.register).not.toHaveBeenCalled();
    expect(
      sent.some((s) => s.cmd === AuthCommands.RequestEmailAuthAction)
    ).toBe(false);
  });

  it('creates the Statocyst-scoped account and shows check your email', async () => {
    const { controller, registerBootstrap, sent } = setup();
    const res = fakeRes();
    await controller.registerSubmit(params, form('csrf-1'), req(withCsrf), res);
    expect(res.statusCode).toBe(200);
    expect(registerBootstrap.register).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'ada@example.com' }),
      'statocyst',
      'adult'
    );
    const mail = sent.find(
      (s) => s.cmd === AuthCommands.RequestEmailAuthAction
    );
    expect(mail?.payload.context.hostedAction.clientId).toBe('statocyst');
    expect(mail?.payload.context.hostedAction.query).toContain(
      'client_id=statocyst'
    );
    expect(String(res.body)).toContain('Check your email');
    expect(String(res.body)).toContain('/api/oauth/login?');
  });

  it('does not reveal a duplicate address', async () => {
    const { controller, registerBootstrap } = setup();
    registerBootstrap.register.mockRejectedValueOnce(new Error('exists'));
    const res = fakeRes();
    await controller.registerSubmit(params, form('csrf-1'), req(withCsrf), res);
    expect(res.statusCode).toBe(400);
    expect(String(res.body)).not.toContain('exists');
  });

  it('login links to register for Statocyst', async () => {
    const { controller } = setup();
    const res = fakeRes();
    await controller.loginForm(params, req(), res);
    expect(String(res.body)).toContain('/api/oauth/register?');
  });

  describe('verify', () => {
    it('GET shows the confirm page without consuming the token', async () => {
      const { controller, sent } = setup();
      const res = fakeRes();
      await controller.verifyForm({ ...params, token: TOKEN }, req(), res);
      expect(res.statusCode).toBe(200);
      expect(res.headers['Cache-Control']).toBe('no-store');
      expect(res.headers['Referrer-Policy']).toBe('same-origin');
      expect(String(res.body)).toContain('Confirm your email');
      expect(
        sent.some((s) => s.cmd === AuthCommands.ConfirmEmailVerification)
      ).toBe(false);
    });

    it('GET without a token is an error page', async () => {
      const { controller } = setup();
      const res = fakeRes();
      await controller.verifyForm(params, req(), res);
      expect(res.statusCode).toBe(400);
    });

    it('POST consumes the token and continues to sign-in with a notice', async () => {
      const { controller, sent } = setup();
      const res = fakeRes();
      await controller.verifySubmit(
        params,
        { csrf: 'csrf-1', token: TOKEN },
        req(withCsrf),
        res
      );
      const call = sent.find(
        (s) => s.cmd === AuthCommands.ConfirmEmailVerification
      );
      expect(call?.payload).toEqual({ token: TOKEN });
      expect(res.statusCode).toBe(303);
      expect(res.headers['Cache-Control']).toBe('no-store');
      const to = location(res);
      expect(to.pathname).toBe('/api/oauth/login');
      expect(to.searchParams.get('client_id')).toBe('statocyst');
      expect(to.searchParams.get('verified')).toBe('1');
      expect(to.searchParams.get('token')).toBeNull();
    });

    it('POST refuses a bad CSRF token', async () => {
      const { controller, sent } = setup();
      const res = fakeRes();
      await controller.verifySubmit(
        params,
        { csrf: 'x', token: TOKEN },
        req(withCsrf),
        res
      );
      expect(res.statusCode).toBe(403);
      expect(
        sent.some((s) => s.cmd === AuthCommands.ConfirmEmailVerification)
      ).toBe(false);
    });

    it.each([
      ['ACTION_TOKEN_EXPIRED', 'expired'],
      ['ACTION_TOKEN_USED', 'already used'],
    ])('shows a themed error for %s', async (code, text) => {
      const { controller } = setup((cmd) =>
        cmd === AuthCommands.ConfirmEmailVerification
          ? Object.assign(new Error(code), { code })
          : undefined
      );
      const res = fakeRes();
      await controller.verifySubmit(
        params,
        { csrf: 'csrf-1', token: TOKEN },
        req(withCsrf),
        res
      );
      expect(res.statusCode).toBe(400);
      expect(String(res.body)).toContain(text);
      expect(String(res.body)).not.toContain(TOKEN);
    });

    it('rejects a bad return redirect_uri', async () => {
      const { controller, sent } = setup();
      const res = fakeRes();
      await controller.verifySubmit(
        { ...params, redirect_uri: 'https://evil.example/cb' },
        { csrf: 'csrf-1', token: TOKEN },
        req(withCsrf),
        res
      );
      expect(res.statusCode).toBe(400);
      expect(
        sent.some((s) => s.cmd === AuthCommands.ConfirmEmailVerification)
      ).toBe(false);
    });
  });
});

describe('hosted blog sign-in', () => {
  it.each([true, false])(
    'requires a scoped profile before issuing a code (available %s)',
    async (available) => {
      const { controller, signer, bootstrap, sent } = setup((cmd) =>
        cmd === AuthCommands.OAuthServerValidateAuthorize
          ? { valid: true }
          : undefined
      );
      if (!available)
        bootstrap.ensureAppProfile.mockRejectedValueOnce(
          new Error('profile offline')
        );
      const res = fakeRes();
      const cookie = signer.sign('session', 'user-1', 60_000);
      await controller.authorize(
        {
          ...params,
          client_id: 'retumbl',
          redirect_uri: 'https://blog.example/api/auth/ot/callback',
        },
        req({ cookies: { ot_oauth_sid: cookie } }),
        res
      );
      expect(bootstrap.ensureAppProfile).toHaveBeenCalledWith(
        'user-1',
        'retumbl'
      );
      expect(
        sent.some((item) => item.cmd === AuthCommands.OAuthServerIssueCode)
      ).toBe(available);
      expect(res.statusCode).toBe(available ? 302 : 503);
    }
  );
});

describe('Tuner Daemon consent', () => {
  const installation = {
    serverId: 'alpha',
    name: 'TV <script>',
    owner: 'A & B',
    origin: 'https://tv.example',
  };
  const input = {
    ...params,
    client_id: 'tuner-daemon',
    server_id: 'alpha',
    redirect_uri: installation.origin + '/api/auth/ot/callback',
    state: TOKEN,
  };
  async function open() {
    const s = setup((cmd) =>
      cmd === AuthCommands.OAuthServerValidateAuthorize
        ? { valid: true, installation }
        : undefined
    );
    const cookies = { ot_oauth_sid: s.signer.sign('session', 'user-1', 60000) };
    const page = fakeRes();
    await s.controller.authorize(input, req({ cookies }), page);
    expect(page.body).toContain('TV &lt;script&gt;');
    expect(page.body).toContain('A &amp; B');
    expect(page.body).toContain(installation.origin);
    expect(
      s.sent.some((x) => x.cmd === AuthCommands.OAuthServerIssueCode)
    ).toBe(false);
    const csrf = page.body.match(/name="csrf" value="([^"]+)"/)[1];
    return {
      ...s,
      csrf,
      cookies: {
        ...cookies,
        ot_tuner_consent: page.cookies.ot_tuner_consent.value,
      },
    };
  }
  it.each(['approve', 'deny'])(
    'only issues a code on explicit approval (%s)',
    async (decision) => {
      const { controller, sent, csrf, cookies } = await open();
      const res = fakeRes();
      await controller.tunerConsent(
        input,
        { decision, csrf },
        req({ cookies }),
        res
      );
      expect(location(res).searchParams.get('state')).toBe(TOKEN);
      const issued = sent.find(
        (x) => x.cmd === AuthCommands.OAuthServerIssueCode
      );
      if (decision === 'approve') {
        expect(issued?.payload).toMatchObject({
          userId: 'user-1',
          serverId: 'alpha',
          approvedInstallation: installation,
        });
        expect(location(res).searchParams.get('code')).toBe('the-code');
      } else {
        expect(issued).toBeUndefined();
        expect(location(res).searchParams.get('error')).toBe('access_denied');
      }
    }
  );
  it('rejects changed requests, session substitution and missing proof', async () => {
    const { controller, sent, csrf, cookies, signer } = await open();
    for (const [query, proof, jar] of [
      [{ ...input, state: 'other' }, csrf, cookies],
      [input, '', cookies],
      [
        input,
        csrf,
        { ...cookies, ot_oauth_sid: signer.sign('session', 'other', 60000) },
      ],
    ] as const) {
      const res = fakeRes();
      await controller.tunerConsent(
        query,
        { decision: 'approve', csrf: proof },
        req({ cookies: jar }),
        res
      );
      expect(res.statusCode).toBe(403);
    }
    expect(sent.some((x) => x.cmd === AuthCommands.OAuthServerIssueCode)).toBe(
      false
    );
  });
});

describe('Tuner Daemon pairing', () => {
  const ORIGIN = 'https://teevee.example';
  const pairing = {
    name: 'Living <room>',
    origin: ORIGIN,
    fingerprint: '0123-4567-89ab-cdef',
    listed: false,
  };
  const input = {
    response_type: 'code',
    client_id: 'tuner-daemon',
    install: '1',
    redirect_uri: ORIGIN + '/api/ot/connect/callback',
    state: TOKEN,
    code_challenge: 'c'.repeat(43),
    code_challenge_method: 'S256',
    client_name: pairing.name,
    origin: ORIGIN,
    public_key: 'k'.repeat(43),
    listed: 'false',
    proof: 'a.b.c',
  };
  const handler = (cmd: string): unknown =>
    cmd === AuthCommands.OAuthServerValidateAuthorize
      ? { valid: true, pairing }
      : undefined;
  async function open(h: (cmd: string) => unknown = handler) {
    const s = setup(h);
    const cookies = { ot_oauth_sid: s.signer.sign('session', 'user-1', 60000) };
    const page = fakeRes();
    await s.controller.authorize(input, req({ cookies }), page);
    const csrf = page.body.match(/name="csrf" value="([^"]+)"/)[1];
    return {
      ...s,
      page,
      csrf,
      cookies: {
        ...cookies,
        ot_tuner_consent: page.cookies.ot_tuner_consent.value,
      },
    };
  }

  it('shows name, origin, fingerprint and the Listed choice, and issues nothing yet', async () => {
    const { page, sent } = await open();
    expect(page.statusCode).toBe(200);
    expect(page.body).toContain('Living &lt;room&gt;');
    expect(page.body).toContain(ORIGIN);
    expect(page.body).toContain('0123-4567-89ab-cdef');
    expect(page.body).toMatch(LISTED_IN_FORM);
    expect(page.body).toContain('/api/oauth/tuner-pair?');
    expect(sent.some((x) => x.cmd === AuthCommands.OAuthServerIssueCode)).toBe(
      false
    );
  });

  it('sends a signed-out visitor to login, keeping every pairing field', async () => {
    const { controller } = setup(handler);
    const res = fakeRes();
    await controller.authorize(input, req(), res);
    const loc = location(res);
    expect(loc.pathname).toBe('/api/oauth/login');
    for (const key of ['install', 'origin', 'public_key', 'proof', 'listed'])
      expect(loc.searchParams.get(key)).toBe(
        (input as Record<string, string>)[key]
      );
  });

  it('approval issues an install-mode code with the owner and Listed choice', async () => {
    const { controller, sent, csrf, cookies } = await open();
    const res = fakeRes();
    await controller.tunerPair(
      input,
      { decision: 'approve', csrf, listed: 'true' },
      req({ cookies }),
      res
    );
    const issued = sent.find(
      (x) => x.cmd === AuthCommands.OAuthServerIssueCode
    );
    expect(issued?.payload).toMatchObject({
      userId: 'user-1',
      clientId: 'tuner-daemon',
      install: { owner: 'Avery', listed: true },
    });
    expect(location(res).origin).toBe(ORIGIN);
    expect(location(res).searchParams.get('code')).toBe('the-code');
    expect(location(res).searchParams.get('state')).toBe(TOKEN);
  });

  it('creates the client-interface profile before resolving the owner', async () => {
    const { controller, csrf, cookies, bootstrap } = await open();
    const res = fakeRes();
    await controller.tunerPair(
      input,
      { decision: 'approve', csrf },
      req({ cookies }),
      res
    );
    expect(bootstrap.ensureAppProfile).toHaveBeenCalledWith(
      'user-1',
      'client-interface'
    );
    expect(location(res).searchParams.get('code')).toBe('the-code');
  });

  it('shows a specific message and issues nothing when the owner profile cannot be set up', async () => {
    const { controller, sent, csrf, cookies, bootstrap } = await open();
    bootstrap.ensureAppProfile.mockRejectedValueOnce(new Error('boom'));
    const res = fakeRes();
    await controller.tunerPair(
      input,
      { decision: 'approve', csrf },
      req({ cookies }),
      res
    );
    expect(res.statusCode).toBe(400);
    expect(res.body).toContain(
      'could not set up your Optimistic Tanuki profile'
    );
    expect(sent.some((x) => x.cmd === AuthCommands.OAuthServerIssueCode)).toBe(
      false
    );
  });

  it('denial redirects with access_denied and issues nothing', async () => {
    const { controller, sent, csrf, cookies } = await open();
    const res = fakeRes();
    await controller.tunerPair(
      input,
      { decision: 'deny', csrf },
      req({ cookies }),
      res
    );
    expect(location(res).searchParams.get('error')).toBe('access_denied');
    expect(sent.some((x) => x.cmd === AuthCommands.OAuthServerIssueCode)).toBe(
      false
    );
  });

  it('rejects a missing or wrong CSRF token, a changed request and another session', async () => {
    const { controller, sent, csrf, cookies, signer } = await open();
    for (const [query, token, jar] of [
      [input, '', cookies],
      [input, 'x'.repeat(32), cookies],
      [{ ...input, state: 'other' }, csrf, cookies],
      [
        input,
        csrf,
        { ...cookies, ot_oauth_sid: signer.sign('session', 'other', 60000) },
      ],
    ] as const) {
      const res = fakeRes();
      await controller.tunerPair(
        query,
        { decision: 'approve', csrf: token },
        req({ cookies: jar }),
        res
      );
      expect(res.statusCode).toBe(403);
    }
    expect(sent.some((x) => x.cmd === AuthCommands.OAuthServerIssueCode)).toBe(
      false
    );
  });

  it('shows a clear message when Listed is refused and lets the approver retry', async () => {
    const { controller, csrf, cookies } = await open((cmd) =>
      cmd === AuthCommands.OAuthServerIssueCode
        ? new Error('LISTED_UNREACHABLE')
        : handler(cmd)
    );
    const res = fakeRes();
    await controller.tunerPair(
      input,
      { decision: 'approve', csrf, listed: 'true' },
      req({ cookies }),
      res
    );
    expect(res.statusCode).toBe(400);
    expect(res.body).toContain('could not reach this server');
    expect(res.body).toContain('name="listed"');
    expect(res.cookies['ot_tuner_consent']).toBeDefined();
  });

  it('device/code forwards pairing fields only for tuner-daemon', async () => {
    const c = setup(() => ({ ok: true, body: { device_code: 'd' } }));
    await c.controller.deviceCode(
      {
        client_id: 'tuner-daemon',
        client_name: 'TV',
        install: '1',
        origin: ORIGIN,
        public_key: 'k',
        proof: 'p',
        listed: 'true',
        junk: 1,
      },
      fakeRes()
    );
    await c.controller.deviceCode(
      { client_id: 'statocyst', client_name: 'Box', install: '1', proof: 'p' },
      fakeRes()
    );
    const payloads = c.sent
      .filter((x) => x.cmd === AuthCommands.OAuthServerDeviceCode)
      .map((x) => x.payload);
    expect(payloads[0]).toEqual({
      client_id: 'tuner-daemon',
      client_name: 'TV',
      install: '1',
      origin: ORIGIN,
      public_key: 'k',
      proof: 'p',
      listed: 'true',
    });
    expect(payloads[1]).toEqual({ client_id: 'statocyst', client_name: 'Box' });
  });

  it('device approval of a pairing shows the fingerprint and passes owner and listing; Statocyst approval does not', async () => {
    const lookup = (cmd: string) =>
      cmd === AuthCommands.OAuthServerDeviceLookup
        ? {
            found: true,
            clientName: 'TV',
            pairing: {
              origin: ORIGIN,
              fingerprint: pairing.fingerprint,
              listed: false,
            },
          }
        : cmd === AuthCommands.OAuthServerDeviceDecide
        ? { ok: true }
        : undefined;
    const c = setup(lookup);
    const cookies = { ot_oauth_sid: c.signer.sign('session', 'user-1', 60000) };
    const form = fakeRes();
    await c.controller.deviceForm(
      { user_code: 'ABCD-EFGH' },
      req({ cookies }),
      form
    );
    expect(form.body).toContain(pairing.fingerprint);
    expect(form.body).toContain('name="install" value="1"');
    expect(form.body).toMatch(LISTED_IN_FORM);
    const csrf = form.cookies['ot_oauth_csrf'].value;
    const res = fakeRes();
    await c.controller.deviceSubmit(
      {
        csrf,
        user_code: 'ABCD-EFGH',
        decision: 'approve',
        install: '1',
        listed: 'true',
      },
      req({ cookies: { ...cookies, ot_oauth_csrf: csrf } }),
      res
    );
    const decide = c.sent.find(
      (x) => x.cmd === AuthCommands.OAuthServerDeviceDecide
    );
    expect(decide?.payload).toEqual({
      user_code: 'ABCD-EFGH',
      userId: 'user-1',
      approve: true,
      owner: 'Avery',
      listed: true,
    });
    // A Statocyst approval has the exact payload it always had.
    const plain = setup((cmd) =>
      cmd === AuthCommands.OAuthServerDeviceDecide ? { ok: true } : undefined
    );
    await plain.controller.deviceSubmit(
      {
        csrf,
        user_code: 'ABCD-EFGH',
        decision: 'approve',
        listed: 'true',
        owner: 'x',
      },
      req({ cookies: { ...cookies, ot_oauth_csrf: csrf } }),
      fakeRes()
    );
    expect(
      plain.sent.find((x) => x.cmd === AuthCommands.OAuthServerDeviceDecide)
        ?.payload
    ).toEqual({ user_code: 'ABCD-EFGH', userId: 'user-1', approve: true });
    expect(plain.social.send).not.toHaveBeenCalled();
  });
});

describe('OAuthServerController Tuner device pairing fixes', () => {
  const lookup = (clientId: string) => (cmd: string) =>
    cmd === AuthCommands.OAuthServerDeviceLookup
      ? {
          found: true,
          clientId,
          clientName: 'TV',
          ...(clientId === 'tuner-daemon'
            ? {
                pairing: {
                  origin: 'https://teevee.example',
                  fingerprint: 'ab:cd',
                  listed: false,
                },
              }
            : {}),
        }
      : cmd === AuthCommands.OAuthServerDeviceDecide
      ? { ok: true }
      : undefined;
  const sess = (c: any) => ({
    ot_oauth_sid: c.signer.sign('session', 'user-1', 60000),
  });
  const approve = async (c: any, body: Record<string, unknown> = {}) => {
    const cookies = { ...sess(c), ot_oauth_csrf: 'c'.repeat(32) };
    const res = fakeRes();
    await c.controller.deviceSubmit(
      {
        csrf: 'c'.repeat(32),
        user_code: 'ABCD-EFGH',
        decision: 'approve',
        install: '1',
        ...body,
      },
      req({ cookies }),
      res
    );
    return res;
  };

  it('themes a Tuner device page with Optimistic Tanuki, not Statocyst', async () => {
    const c = setup(lookup('tuner-daemon'));
    const res = fakeRes();
    await c.controller.deviceForm(
      { user_code: 'ABCD-EFGH' },
      req({ cookies: sess(c) }),
      res
    );
    expect(res.body).toContain('Optimistic Tanuki');
    expect(res.body).not.toContain('Statocyst');
  });

  it('keeps the Statocyst theme for a Statocyst device page', async () => {
    const c = setup(lookup('statocyst'));
    const res = fakeRes();
    await c.controller.deviceForm(
      { user_code: 'ABCD-EFGH' },
      req({ cookies: sess(c) }),
      res
    );
    expect(res.body).toContain('Statocyst');
  });

  it('themes the device sign-in page by the code client, server-side', async () => {
    const tuner = setup(lookup('tuner-daemon'));
    const login = fakeRes();
    await tuner.controller.loginForm(
      { return: '/api/oauth/device?user_code=ABCD-EFGH' },
      req(),
      login
    );
    expect(login.body).not.toContain('Statocyst');
    const stato = setup(lookup('statocyst'));
    const login2 = fakeRes();
    await stato.controller.loginForm(
      { return: '/api/oauth/device?user_code=ABCD-EFGH' },
      req(),
      login2
    );
    expect(login2.body).toContain('Statocyst');
  });

  it('creates the client-interface profile on device approval and passes the owner', async () => {
    const c = setup(lookup('tuner-daemon'));
    const res = await approve(c);
    expect(res.statusCode).toBe(200);
    expect(c.bootstrap.ensureAppProfile).toHaveBeenCalledWith(
      'user-1',
      'client-interface'
    );
    expect(res.body).not.toContain('Statocyst');
    expect(
      c.sent.find((x) => x.cmd === AuthCommands.OAuthServerDeviceDecide)
        ?.payload
    ).toMatchObject({ owner: 'Avery' });
  });

  it('shows the specific message and does not decide when the profile cannot be set up', async () => {
    const c = setup(lookup('tuner-daemon'));
    c.bootstrap.ensureAppProfile.mockRejectedValueOnce(new Error('boom'));
    const res = await approve(c);
    expect(res.statusCode).toBe(400);
    expect(res.body).toContain(
      'could not set up your Optimistic Tanuki profile'
    );
    expect(
      c.sent.some((x) => x.cmd === AuthCommands.OAuthServerDeviceDecide)
    ).toBe(false);
  });
});

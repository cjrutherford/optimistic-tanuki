import { ConfigService } from '@nestjs/config';
import { AuthCommands } from '@optimistic-tanuki/constants';
import { of, throwError } from 'rxjs';
import {
  generateThemeResponsiveColors,
  getPersonalityById,
  renderOAuthClientTheme,
} from '@optimistic-tanuki/theme-models';
import { OAuthServerController } from './oauth-server.controller';
import { errorPage } from './oauth-server-pages';
import { OAuthServerSigner } from './oauth-server-signer';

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
  const controller = new OAuthServerController(
    client,
    config as unknown as ConfigService,
    bootstrap as unknown as ConstructorParameters<
      typeof OAuthServerController
    >[2]
  );
  const signer = new OAuthServerSigner(SECRET);
  return { controller, client, sent, signer, bootstrap };
}

const req = (extra: any = {}) =>
  ({ cookies: {}, secure: true, get: () => undefined, ...extra } as any);
const location = (res: any) =>
  new URL(res.headers['Location'], 'https://ot.test');

describe('OAuthServerController /authorize', () => {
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

  it('themes statocyst from the electric personality and the Statocyst primary', async () => {
    const res = await render('statocyst');
    const electric = getPersonalityById('electric');
    if (!electric) throw new Error('electric personality missing');
    const light = generateThemeResponsiveColors(
      '#38e1ff',
      electric.colorGeneration,
      'light',
      electric.contrast.minimumRatio
    );
    const dark = generateThemeResponsiveColors(
      '#38e1ff',
      electric.colorGeneration,
      'dark',
      electric.contrast.minimumRatio
    );
    expect(res.body).toContain(`--background:${light.background}`);
    expect(res.body).toContain(`--surface:${light.surface}`);
    expect(res.body).toContain('@media (prefers-color-scheme:dark)');
    expect(res.body).toContain(`--background:${dark.background}`);
    expect(res.body).toContain('<span>Statocyst</span>');
    expect(res.body).toContain('Optimistic Tanuki account');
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

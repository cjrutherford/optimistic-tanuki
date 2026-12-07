import { ConfigService } from '@nestjs/config';
import { AuthCommands } from '@optimistic-tanuki/constants';
import { of, throwError } from 'rxjs';
import { OAuthServerController } from './oauth-server.controller';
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
  const controller = new OAuthServerController(
    client,
    config as unknown as ConfigService
  );
  const signer = new OAuthServerSigner(SECRET);
  return { controller, client, sent, signer };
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

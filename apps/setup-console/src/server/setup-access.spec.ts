import type { NextFunction, Request, Response } from 'express';
import { createSetupAccess } from './setup-access';

describe('Setup Console access boundary', () => {
  const token = 'a'.repeat(64);
  function request(overrides: Record<string, unknown> = {}) {
    const req = {
      method: 'GET',
      socket: { remoteAddress: '127.0.0.1' },
      headers: {
        host: 'localhost:8099',
        authorization: `Basic ${Buffer.from(`setup:${token}`).toString(
          'base64'
        )}`,
      },
      ...overrides,
    } as unknown as Request;
    const res = {
      setHeader: jest.fn(),
      status: jest.fn().mockReturnThis(),
      end: jest.fn(),
    } as unknown as Response;
    const next = jest.fn();
    return { req, res, next };
  }
  function run(env: NodeJS.ProcessEnv, overrides = {}) {
    const ctx = request(overrides);
    createSetupAccess(env)(ctx.req, ctx.res, ctx.next as NextFunction);
    return ctx;
  }
  const enabled = {
    SETUP_CONSOLE_ENABLED: 'true',
    SETUP_CONSOLE_ACCESS_TOKEN: token,
  };

  it.each([
    {},
    { ...enabled, SETUP_CONSOLE_ENABLED: 'false' },
    { ...enabled, SETUP_CONSOLE_ACCESS_TOKEN: 'short' },
  ])('fails closed without explicit valid configuration', (env) => {
    const { res, next } = run(env);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(next).not.toHaveBeenCalled();
  });
  it('requires credentials even for reads of setup state', () => {
    const { res, next } = run(enabled, { headers: { host: 'localhost:8099' } });
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });
  it('rejects incorrect credentials', () => {
    const { res } = run(enabled, {
      headers: {
        host: 'localhost:8099',
        authorization:
          'Basic ' + Buffer.from('setup:incorrect').toString('base64'),
      },
    });
    expect(res.status).toHaveBeenCalledWith(401);
  });
  it.each(['192.168.1.20', '::ffff:192.168.1.20'])(
    'rejects remote peers regardless of forwarded headers: %s',
    (remoteAddress) => {
      const { res } = run(enabled, { socket: { remoteAddress } });
      expect(res.status).toHaveBeenCalledWith(403);
    }
  );
  it('rejects DNS rebinding hosts', () => {
    const { res } = run(enabled, {
      headers: { host: 'attacker.example:8099' },
    });
    expect(res.status).toHaveBeenCalledWith(403);
  });
  it('allows authenticated local access and disables caching', () => {
    const { next, res } = run(enabled);
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
  });
  it('rejects a cross-origin mutation with valid credentials', () => {
    const headers = request().req.headers;
    const { res, next } = run(enabled, {
      method: 'PUT',
      headers: { ...headers, origin: 'https://attacker.example' },
    });
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });
  it('allows a same-origin mutation', () => {
    const headers = request().req.headers;
    expect(
      run(enabled, {
        method: 'PUT',
        headers: { ...headers, origin: 'http://localhost:8099' },
      }).next
    ).toHaveBeenCalled();
  });
});

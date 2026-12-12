import express from 'express';
import { createServer, request } from 'node:http';
import { createSetupAccess } from './setup-access';

describe('Setup Console HTTP boundary', () => {
  it('protects both the UI and secret-like API paths before handlers execute', async () => {
    const token = 'b'.repeat(64);
    const app = express();
    app.use(
      createSetupAccess({
        SETUP_CONSOLE_ENABLED: 'true',
        SETUP_CONSOLE_ACCESS_TOKEN: token,
      })
    );
    const handler = jest.fn((_req, res) => res.json({ fixture: true }));
    app.get('/', handler);
    app.get('/api/setup/secrets', handler);
    app.put('/api/setup/secrets', handler);
    const server = createServer(app);
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve)
    );
    const address = server.address();
    if (!address || typeof address === 'string')
      throw new Error('Missing test listener');
    const port = address.port;
    const call = (
      path: string,
      headers: Record<string, string> = {},
      method = 'GET'
    ) =>
      new Promise<number>((resolve, reject) => {
        const req = request(
          { host: '127.0.0.1', port, path, method, headers },
          (res) => {
            res.resume();
            res.on('end', () => resolve(res.statusCode!));
          }
        );
        req.on('error', reject);
        req.end();
      });
    const authorization = `Basic ${Buffer.from(`setup:${token}`).toString(
      'base64'
    )}`;
    try {
      expect(await call('/')).toBe(401);
      expect(await call('/api/setup/secrets')).toBe(401);
      expect(await call('/api/setup/secrets', {}, 'PUT')).toBe(401);
      expect(
        await call(
          '/api/setup/secrets',
          { authorization, origin: 'https://attacker.example' },
          'PUT'
        )
      ).toBe(403);
      expect(handler).not.toHaveBeenCalled();
      expect(await call('/api/setup/secrets', { authorization })).toBe(200);
      expect(handler).toHaveBeenCalledTimes(1);
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
    }
  });
});

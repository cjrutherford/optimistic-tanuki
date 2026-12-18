/** Exercise a compiled daemon over real TLS. Only the DNS answer and the TCP destination are simulated. */
import { mock } from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import express from 'express';
import https from 'node:https';
import {
  register,
  manage,
} from '../../apps/authentication/src/oauth-server/tuner-registration';
import { store, server } from '@optimistic-tanuki/tuner-server';

async function verify() {
  const modulePath = process.env.TUNER_REGISTRATION_MODULE;
  assert.ok(modulePath, 'Provide the compiled daemon registration module');
  assert.match(
    process.env.TUNER_TEST_REDIS ?? '',
    /^redis:\/\/127\.0\.0\.1:\d+$/
  );
  const { mountRegistration } = require(modulePath);
  process.env.TUNER_REDIS_URL = process.env.TUNER_TEST_REDIS;
  process.env.TUNER_ENABLED = 'true';
  const issuer = (process.env.TD_OT_REGISTRATION_ISSUER =
    'https://ot.example.test');
  const db = await store();
  const dir = mkdtempSync(join(tmpdir(), 'tuner-tls-'));
  const origin = 'https://tv.example.test',
    admin = randomUUID(),
    owner = randomUUID();
  let listener: https.Server | undefined;
  try {
    assert.equal(await db.dbSize(), 0, 'Use an empty disposable database');
    const key = join(dir, 'key.pem'),
      cert = join(dir, 'cert.pem');
    execFileSync(
      'openssl',
      [
        'req',
        '-new',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-x509',
        '-days',
        '1',
        '-keyout',
        key,
        '-out',
        cert,
        '-subj',
        '/CN=tv.example.test',
        '-addext',
        'subjectAltName=DNS:tv.example.test',
      ],
      { stdio: 'ignore' }
    );
    const ca = readFileSync(cert);
    const app = express();
    app.use(express.json());
    mountRegistration(
      app,
      (
        req: express.Request,
        res: express.Response,
        next: express.NextFunction
      ) => (req.get('Authorization') === admin ? next() : res.sendStatus(403)),
      dir,
      null
    );
    listener = https.createServer({ cert: ca, key: readFileSync(key) }, app);
    listener.listen(0, '127.0.0.1');
    await once(listener, 'listening');
    const address = listener.address();
    assert.ok(address && typeof address === 'object');
    const local = {
      ca,
      port: address.port,
      hostname: '127.0.0.1',
      servername: 'tv.example.test',
    };
    const request = https.request({
      ...local,
      path: '/api/ot/registration',
      method: 'POST',
      headers: { Authorization: admin, 'Content-Type': 'application/json' },
    });
    const response = once(request, 'response');
    request.end(JSON.stringify({ origin, listed: false }));
    const [result] = await response;
    assert.equal(result.statusCode, 200);
    let body = '';
    for await (const part of result) body += part;
    const link = new URL(JSON.parse(body).url);
    assert.equal(link.origin, issuer);
    assert.equal(link.searchParams.get('origin'), origin);
    const challenge = link.searchParams.get('challenge');
    const pinned = '93.184.216.34';
    mock.method(require('node:dns/promises'), 'resolve4', async () => [pinned]);
    const realGet = https.get;
    mock.method(https, 'get', (url: URL, options: any, callback: any) => {
      assert.equal(url.href, origin + '/api/ot/registration/' + challenge);
      options.lookup(url.hostname, {}, (error: unknown, ip: string) => {
        assert.ifError(error);
        assert.equal(ip, pinned);
      });
      // Keep SNI and hostname checks intact. Route only this fixture to the local listener.
      return realGet(
        url,
        {
          ...options,
          ca,
          port: address.port,
          lookup: (_host: any, _opt: any, cb: any) => cb(null, '127.0.0.1', 4),
        },
        callback
      );
    });
    const submit = () =>
      register(issuer, owner, 'Fixture owner', {
        origin,
        challenge,
        name: 'Private TV',
      });
    const entry = await submit();
    assert.equal(entry.listed, false);
    assert.equal((await server(entry.serverId))?.ownerId, owner);
    await assert.rejects(submit, /already spent/);
    assert.deepEqual(await manage(randomUUID(), { action: 'list' }), {
      servers: [],
    });
    console.log(
      'PASS: daemon HTTPS challenge, hostname verification, pinned destination, OT registration, replay rejection and directory privacy'
    );
  } finally {
    mock.restoreAll();
    listener?.close();
    db.destroy();
    rmSync(dir, { recursive: true, force: true });
  }
}
verify().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

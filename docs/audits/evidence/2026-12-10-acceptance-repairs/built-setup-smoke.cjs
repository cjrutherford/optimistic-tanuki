const { spawn } = require('node:child_process');
const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { once } = require('node:events');
const { createServer } = require('node:net');
const { randomBytes } = require('node:crypto');
(async () => {
  const root = mkdtempSync(join(tmpdir(), 'ot-setup-smoke-'));
  const probe = createServer();
  probe.listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const port = probe.address().port;
  await new Promise((r) => probe.close(r));
  const token = randomBytes(32).toString('hex');
  writeFileSync(join(root, '.secrets'), 'FIXTURE_ONLY=not-a-real-secret\n', {
    mode: 0o600,
  });
  let child;
  async function start(enabled) {
    child = spawn(
      process.execPath,
      ['dist/apps/setup-console/server/server.mjs'],
      {
        stdio: 'ignore',
        env: {
          ...process.env,
          PORT: String(port),
          SETUP_CONSOLE_ENABLED: enabled,
          SETUP_CONSOLE_ACCESS_TOKEN: token,
          SETUP_WORKSPACE_ROOT: root,
          ADMIN_API_SECRETS_PATH: join(root, '.secrets'),
          ADMIN_API_DEPLOYMENT_PATH: join(root, 'production.yaml'),
        },
      }
    );
    for (let i = 0; i < 60; i++) {
      try {
        return await fetch(`http://127.0.0.1:${port}/api/setup/secrets`);
      } catch {}
      if (child.exitCode !== null) throw new Error('Built server exited');
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error('Built server readiness timeout');
  }
  const headers = {
    authorization: 'Basic ' + Buffer.from('setup:' + token).toString('base64'),
  };
  const expect = (ok, label) => {
    if (!ok) throw new Error(label);
    console.log('PASS ' + label);
  };
  try {
    let r = await start('true');
    expect(r.status === 401, 'built secret API rejects anonymous reads');
    r = await fetch(`http://127.0.0.1:${port}/`, { redirect: 'manual' });
    expect(r.status === 401, 'built UI requires authentication');
    r = await fetch(`http://127.0.0.1:${port}/api/setup/secrets`, { headers });
    const data = await r.json();
    expect(
      r.status === 200 && data.data.FIXTURE_ONLY === 'not-a-real-secret',
      'authenticated fixture access succeeds'
    );
    expect(
      r.headers.get('cache-control') === 'no-store',
      'secret responses disable caching'
    );
    r = await fetch(`http://127.0.0.1:${port}/api/setup/secrets`, {
      method: 'PUT',
      headers: {
        ...headers,
        origin: 'https://attacker.example',
        'content-type': 'application/json',
      },
      body: '{}',
    });
    expect(
      r.status === 403,
      'cross-origin mutation denied before setup handlers'
    );
    child.kill('SIGTERM');
    await once(child, 'exit');
    child = undefined;
    r = await start('false');
    expect(r.status === 404, 'disabled built console exposes no secret API');
  } finally {
    if (child && child.exitCode === null) {
      child.kill('SIGTERM');
      await once(child, 'exit');
    }
    rmSync(root, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});

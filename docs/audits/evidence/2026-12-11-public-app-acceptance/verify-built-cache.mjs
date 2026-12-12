// Run from the repository root after the three production Nx builds.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import path from 'node:path';
import { writeDeploymentManifest } from '../../../../scripts/rr12-deployment-manifest.mjs';
const output = path.resolve('.runtime-artifacts/public-acceptance');
const results = [];
for (const [index, app] of [
  'forgeofwill',
  'client-interface',
  'local-hub',
].entries()) {
  const browserDir = path.resolve('dist/apps', app, 'browser');
  const manifest = await writeDeploymentManifest({
    app,
    browserDir,
    sourceRevision: 'unknown',
  });
  const asset = manifest.files.find((f) =>
    /-[A-Za-z0-9_-]{8,}\.js$/.test(f.path)
  );
  assert.ok(asset, `${app}: built hashed JavaScript exists`);
  const staticDocument = manifest.files.find(
    (file) => file.path === 'index.html' || file.path === 'index.csr.html'
  ).path;
  const hasStaticLogin = manifest.files.some(
    (file) => file.path === 'login/index.html'
  );
  const port = 19381 + index,
    origin = `http://127.0.0.1:${port}`;
  const logfile = await fs.open(
    path.join(output, `${app}-http-server.log`),
    'w',
    0o600
  );
  const child = spawn(
    process.execPath,
    [path.resolve('dist/apps', app, 'server/server.mjs')],
    {
      env: {
        ...process.env,
        PORT: String(port),
        GATEWAY_URL: 'http://127.0.0.1:9',
        SSR_ALLOWED_HOSTS: '127.0.0.1,localhost',
      },
      stdio: ['ignore', logfile.fd, logfile.fd],
    }
  );
  try {
    let ready = false;
    for (let attempt = 0; attempt < 60; attempt++) {
      if (child.exitCode !== null)
        throw new Error(`${app} server exited ${child.exitCode}`);
      try {
        const r = await fetch(origin + '/deployment-manifest.json', {
          signal: AbortSignal.timeout(1000),
        });
        if (r.ok) {
          ready = true;
          break;
        }
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.ok(ready, `${app} ready`);
    const record = {
      app,
      origin,
      sourceRevision: null,
      environment:
        'dirty local build, isolated gateway unavailable; no real services',
      checks: [],
    };
    for (const [route, expected] of [
      ['/deployment-manifest.json', 'no-cache'],
      ['/' + asset.path, 'public, max-age=31536000, immutable'],
      ['/' + staticDocument, 'no-cache'],
      [
        app === 'forgeofwill' ? '/login' : '/login/',
        hasStaticLogin ? 'no-cache' : 'no-store',
      ],
    ]) {
      const response = await fetch(origin + route, {
        redirect: 'manual',
        signal: AbortSignal.timeout(15000),
      });
      assert.equal(response.status, 200, `${app} ${route} status`);
      assert.equal(
        response.headers.get('cache-control'),
        expected,
        `${app} ${route} cache`
      );
      if (route === '/deployment-manifest.json')
        assert.equal((await response.json()).app, app);
      else await response.arrayBuffer();
      record.checks.push({
        route,
        status: response.status,
        cacheControl: response.headers.get('cache-control'),
      });
    }
    if (app !== 'client-interface') {
      const route = app === 'forgeofwill' ? '/projects' : '/account';
      const response = await fetch(origin + route, {
        redirect: 'manual',
        signal: AbortSignal.timeout(5000),
      });
      assert.equal(response.status, 302);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      record.checks.push({
        route,
        status: response.status,
        cacheControl: 'no-store',
      });
    }
    results.push(record);
    console.log(`${app}: ${record.checks.length} built HTTP checks passed`);
  } finally {
    const stopped = once(child, 'exit');
    child.kill('SIGTERM');
    const timer = setTimeout(() => child.kill('SIGKILL'), 3000);
    await stopped;
    clearTimeout(timer);
    await logfile.close();
  }
}
await fs.writeFile(
  path.join(output, 'built-http-cache.json'),
  JSON.stringify(results, null, 2) + '\n'
);

// Run from the repository root after building setup-console and admin-api.
// Uses only an isolated temporary workspace and a uniquely named Docker project.
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { createServer } = require('node:net');
const { once } = require('node:events');
const { randomBytes } = require('node:crypto');
const assert = require('node:assert/strict');
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function port() {
  const s = createServer();
  s.listen(0, '127.0.0.1');
  await once(s, 'listening');
  const p = s.address().port;
  await new Promise((r) => s.close(r));
  return p;
}
(async () => {
  const repo = process.cwd();
  const root = fs.mkdtempSync(join(tmpdir(), 'ot-p01-'));
  const setupPort = await port(),
    adminPort = await port(),
    ownerPort = await port();
  const composeName = 'otp01' + randomBytes(6).toString('hex');
  const compose = join(root, 'docker-compose.yaml');
  fs.writeFileSync(
    compose,
    `name: ${composeName}\nservices:\n  unselected:\n    image: alpine:latest\n    pull_policy: never\n    network_mode: none\n  probe:\n    image: alpine:latest\n    pull_policy: never\n    command: ["sleep", "300"]\n    stop_grace_period: 1s\n    network_mode: none\n    read_only: true\n    cap_drop: [ALL]\n`
  );
  const log = fs.openSync(join(root, 'process.log'), 'a');
  const env = {
    ...process.env,
    SETUP_WORKSPACE_ROOT: root,
    SETUP_CONSOLE_SKIP_BUILD: 'true',
    SETUP_CONSOLE_OPEN_BROWSER: 'false',
    SETUP_PORT: String(setupPort),
    OWNER_CONSOLE_PORT: String(ownerPort),
    SETUP_CONSOLE_ADMIN_API_URL: `http://127.0.0.1:${adminPort}`,
    ADMIN_API_WORKSPACE_ROOT: root,
    ADMIN_API_PORT: String(adminPort),
    ADMIN_API_DEPLOYMENT_PATH: join(root, 'ops/deployments/production.yaml'),
    ADMIN_API_SECRETS_PATH: join(root, '.secrets'),
    AUTHENTICATION_HOST: '127.0.0.1',
    PROFILE_HOST: '127.0.0.1',
    PERMISSIONS_HOST: '127.0.0.1',
    AUTHENTICATION_PORT: '1',
    PROFILE_PORT: '1',
    PERMISSIONS_PORT: '1',
    ADMIN_API_GATEWAY_URL: 'http://127.0.0.1:1',
    ADMIN_API_JWT_SECRET: 'fixture-only-not-a-deployed-secret',
  };
  delete env.SETUP_CONSOLE_ACCESS_TOKEN;
  let failed = false;
  const children = [];
  const start = (command, args, extra = {}) => {
    const p = spawn(command, args, {
      cwd: repo,
      env: { ...env, ...extra },
      stdio: ['ignore', log, log],
    });
    children.push(p);
    return p;
  };
  const launcher = (mode) => start('bash', ['scripts/first-install.sh', mode]);
  const wait = async (fn, label) => {
    for (let i = 0; i < 120; i++) {
      try {
        if (await fn()) return;
      } catch {}
      await pause(100);
    }
    throw new Error('Timeout: ' + label);
  };
  const request = async (path, token, method = 'GET', body) =>
    fetch(`http://127.0.0.1:${setupPort}${path}`, {
      method,
      headers: {
        ...(token
          ? {
              authorization:
                'Basic ' + Buffer.from('setup:' + token).toString('base64'),
            }
          : {}),
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(path === '/api/setup/deploy' ? 30000 : 5000),
    });
  const stateDir = join(root, '.runtime-artifacts/setup-console');
  const tokenFile = join(stateDir, `${setupPort}.access-token`);
  const stop = () =>
    execFileSync('bash', ['scripts/first-install.sh', 'stop'], {
      cwd: repo,
      env,
      stdio: ['ignore', log, log],
      timeout: 15000,
    });
  const pass = (s) => console.log('PASS ' + s);
  try {
    execFileSync('docker', ['image', 'inspect', 'alpine:latest'], {
      stdio: 'ignore',
    });
    const admin = start(process.execPath, ['dist/apps/admin-api/main.js']);
    await wait(
      async () =>
        (
          await fetch(`http://127.0.0.1:${adminPort}/api/bootstrap/status`, {
            signal: AbortSignal.timeout(1500),
          })
        ).ok,
      'fixture Admin API'
    );
    const setup = launcher('setup');
    await wait(
      async () => (await request('/api/setup/secrets')).status === 401,
      'launcher starts protected console'
    );
    const token = fs.readFileSync(tokenFile, 'utf8');
    assert.equal(fs.statSync(tokenFile).mode & 0o777, 0o600);
    pass(
      'first-install launcher starts with private credentials and anonymous denial'
    );
    const config = {
      version: 'v1alpha1',
      environment: {
        name: 'production',
        namespace: composeName,
        composeMode: 'build',
        targets: ['compose'],
        provider: 'local',
        infra: [],
        services: ['probe'],
      },
      services: [{ serviceId: 'probe', enabled: true }],
      apps: [],
      wizard: { currentStep: 0 },
    };
    assert.equal(
      (await request('/api/setup/state', token, 'PUT', config)).status,
      200
    );
    assert.equal(
      (
        await request('/api/setup/secrets', token, 'PUT', {
          FIXTURE_ONLY: 'yes',
        })
      ).status,
      200
    );
    assert.equal(fs.statSync(join(root, '.secrets')).mode & 0o777, 0o600);
    const rollout = await (
      await request('/api/setup/deploy', token, 'POST', {})
    ).json();
    assert.equal(rollout.success, true, rollout.message);
    const id = execFileSync(
      'docker',
      ['compose', '-f', compose, 'ps', '-q', 'probe'],
      { encoding: 'utf8' }
    ).trim();
    assert.ok(id);
    assert.equal(
      execFileSync(
        'docker',
        ['inspect', '--format', '{{.State.Running}}', id],
        { encoding: 'utf8' }
      ).trim(),
      'true'
    );
    pass(
      'real Setup API deploys only the uniquely named disposable Docker service'
    );
    assert.equal(
      (await request('/api/setup/activate', token, 'POST', {})).status,
      500
    );
    assert.equal(fs.existsSync(join(root, '.setup-complete')), false);
    // This launcher-only fixture has no identity services. Full bootstrap is
    // covered separately; simulate the completion signal only after denial.
    fs.writeFileSync(join(root, '.setup-complete'), 'launcher fixture only');
    await wait(
      () => setup.exitCode !== null,
      'initial setup exits after activation'
    );
    assert.equal(setup.exitCode, 0);
    assert.equal(
      execFileSync(
        'docker',
        ['compose', '-f', compose, 'ps', '-aq', 'unselected'],
        { encoding: 'utf8' }
      ).trim(),
      ''
    );

    assert.ok(fs.existsSync(join(root, '.setup-complete')));
    await wait(async () => {
      try {
        await request('/');
        return false;
      } catch {
        return true;
      }
    }, 'initial console stops');
    pass(
      'empty activation is denied and launcher shuts down after an explicit fixture completion signal'
    );
    const reconfigure = launcher('reconfigure');
    await wait(
      async () => (await request('/api/setup/status', token)).ok,
      'reconfiguration starts'
    );
    const status = await (await request('/api/setup/status', token)).json();
    assert.equal(status.phase, 'reconfigure');
    assert.equal(status.configured, false);
    // A bad service selection must leave the previously running release intact.
    const broken = structuredClone(config);
    broken.services = [{ serviceId: 'missing-upgrade', enabled: true }];
    broken.environment.services = ['missing-upgrade'];
    assert.ok((await request('/api/setup/state', token, 'PUT', broken)).ok);
    const failedUpgrade = await (
      await request('/api/setup/deploy', token, 'POST', {})
    ).json();
    assert.equal(failedUpgrade.success, false);
    assert.match(failedUpgrade.message, /missing-upgrade/);
    const runningProbe = () =>
      execFileSync(
        'docker',
        ['compose', '-f', compose, 'ps', '--status', 'running', '-q', 'probe'],
        { encoding: 'utf8' }
      ).trim();
    assert.equal(runningProbe(), id);
    assert.ok(fs.existsSync(join(root, '.setup-complete')));
    assert.equal(
      (await (await request('/api/setup/deploy-progress', token)).json())
        .activePhase,
      'error'
    );
    // Restore the known-good selection, and deploy an observable new revision.
    assert.ok((await request('/api/setup/state', token, 'PUT', config)).ok);
    fs.appendFileSync(compose, '    labels:\n      fixture.revision: "2"\n');
    const recovery = await (
      await request('/api/setup/deploy', token, 'POST', {})
    ).json();
    assert.equal(recovery.success, true, recovery.message);
    const upgraded = runningProbe();
    assert.ok(upgraded && upgraded !== id);
    assert.equal(
      execFileSync(
        'docker',
        [
          'inspect',
          '--format',
          '{{index .Config.Labels "fixture.revision"}}',
          upgraded,
        ],
        { encoding: 'utf8' }
      ).trim(),
      '2'
    );
    assert.equal(
      (await (await request('/api/setup/deploy-progress', token)).json()).error,
      null
    );
    pass(
      'failed upgrade preserves the running service and corrected retry installs revision 2'
    );
    config.environment.namespace = 'changed-fixture';
    await request('/api/setup/state', token, 'PUT', config);
    assert.equal(
      (await (await request('/api/setup/state', token)).json()).data.environment
        .namespace,
      'changed-fixture'
    );
    assert.equal(fs.readFileSync(tokenFile, 'utf8'), token);
    pass(
      'explicit reconfiguration preserves credential and persists configuration changes'
    );
    stop();
    fs.unlinkSync(tokenFile);
    launcher('reconfigure');
    await wait(
      async () => (await request('/api/setup/status')).status === 401,
      'rotated console starts'
    );
    const rotated = fs.readFileSync(tokenFile, 'utf8');
    assert.notEqual(rotated, token);
    assert.equal((await request('/api/setup/secrets', token)).status, 401);
    assert.equal((await request('/api/setup/secrets', rotated)).status, 200);
    pass(
      'credential rotation rejects the previous password and accepts the replacement'
    );
    const otherState = join(stateDir, `${ownerPort}.mode`);
    fs.writeFileSync(otherState, 'other-port-fixture');
    stop();
    assert.equal(fs.existsSync(join(stateDir, `${setupPort}.pid`)), false);
    assert.equal(fs.readFileSync(otherState, 'utf8'), 'other-port-fixture');
    pass('stop removes only this workspace/port lifecycle state');
  } catch (e) {
    failed = true;
    console.error('Fixture process log retained at ' + root);
    throw e;
  } finally {
    try {
      stop();
    } catch {}
    for (const child of children)
      if (child.exitCode === null) child.kill('SIGTERM');
    try {
      execFileSync(
        'docker',
        ['compose', '-f', compose, 'down', '--volumes', '--remove-orphans'],
        { stdio: 'ignore', timeout: 20000 }
      );
    } catch (error) {
      failed = true;
      process.exitCode = 1;
      console.error('Fixture Docker cleanup failed: ' + error.message);
    }
    fs.closeSync(log);
    // Process logs contain fixture values only. Retain failed fixtures for diagnosis.
    if (!failed) fs.rmSync(root, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});

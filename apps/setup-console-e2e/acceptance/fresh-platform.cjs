// Fresh core installation through the real Setup Console APIs; no manual seeds.
// Run from the workspace root after building Setup Console/Admin API and compiler.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { spawn, execFileSync } = require('node:child_process');
const { createServer } = require('node:net');
const { once } = require('node:events');
const yaml = require('js-yaml');
const assert = require('node:assert/strict');
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const allocatedPorts = new Set();
async function freePort() {
  // Avoid the OS ephemeral source-port range: setup traffic can otherwise
  // occupy a port reserved for a container before its delayed startup.
  for (let attempt = 0; attempt < 100; attempt++) {
    const port = crypto.randomInt(18000, 29000);
    if (allocatedPorts.has(port)) continue;
    const server = createServer();
    try {
      server.listen(port, '127.0.0.1');
      await once(server, 'listening');
      await new Promise((resolve) => server.close(resolve));
      allocatedPorts.add(port);
      return port;
    } catch {
      server.close();
    }
  }
  throw new Error('No free isolated acceptance port available');
}

(async () => {
  const repo = process.cwd(),
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'ot-fresh-install-'));
  const evidence = path.resolve(
    process.env.INSTALLER_EVIDENCE_DIR ||
      '.runtime-artifacts/installer-gaps/fresh'
  );
  fs.mkdirSync(evidence, { recursive: true });
  const project = 'otfresh' + crypto.randomBytes(5).toString('hex');
  const ports = {};
  for (const key of [
    'postgres',
    'authentication',
    'profile',
    'permissions',
    'gateway',
    'owner-console',
    'admin-api',
    'setup-console',
  ])
    ports[key] = await freePort();
  const secret = crypto.randomBytes(24).toString('hex'),
    jwt = crypto.randomBytes(32).toString('hex'),
    access = crypto.randomBytes(32).toString('hex'),
    password = crypto.randomBytes(24).toString('hex');
  const email =
    'operator-' + crypto.randomBytes(4).toString('hex') + '@example.invalid';
  const events = [],
    children = [];
  let failed = false;
  const sensitive = [secret, jwt, access, password, email];
  const redact = (text) =>
    sensitive.reduce(
      (a, s) => a.split(s).join('[fixture-value]'),
      String(text)
    );
  const record = (step, details = {}) => {
    events.push({ step, result: 'PASS', ...details });
    fs.writeFileSync(
      path.join(evidence, 'results.json'),
      JSON.stringify(events, null, 2)
    );
    console.log('PASS ' + step);
  };
  const compose = path.join(root, 'docker-compose.yaml');
  const docker = (args) =>
    execFileSync('docker', ['compose', '-f', compose, ...args], {
      encoding: 'utf8',
      timeout: 45000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  const start = (entry, env) => {
    const log = fs.openSync(
      path.join(root, path.basename(entry) + '.log'),
      'a'
    );
    const child = spawn(process.execPath, [entry], {
      env: { ...process.env, ...env },
      stdio: ['ignore', log, log],
    });
    fs.closeSync(log);
    children.push(child);
    return child;
  };
  const base = 'http://127.0.0.1:' + ports['setup-console'];
  const auth = {
    authorization: 'Basic ' + Buffer.from('setup:' + access).toString('base64'),
  };
  const request = async (route, method = 'GET', body) => {
    const res = await fetch(base + '/api/setup' + route, {
      method,
      headers: {
        ...auth,
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(240000),
    });
    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text.slice(0, 200) };
    }
    return { status: res.status, data };
  };
  const ready = async (url, headers = {}) => {
    for (let i = 0; i < 120; i++) {
      try {
        const r = await fetch(url, {
          headers,
          signal: AbortSignal.timeout(1000),
        });
        if (r.ok) return;
      } catch {}
      await pause(100);
    }
    throw new Error('Readiness timeout');
  };
  try {
    const localBuilds = process.env.SETUP_TRIAL_LOCAL_BUILDS === 'true';
    const original = yaml.load(
      fs.readFileSync('e2e/docker-compose.e2e-stack.yaml', 'utf8')
    ).services;
    const registry = JSON.parse(
      fs.readFileSync(
        'libs/app-registry-backend/src/lib/default-registry.json',
        'utf8'
      )
    );
    for (const app of registry.apps)
      if (app.appId === 'owner-console')
        Object.assign(app, {
          domain: '127.0.0.1',
          uiBaseUrl: 'http://127.0.0.1:' + ports['owner-console'],
          apiBaseUrl: 'http://127.0.0.1:' + ports.gateway,
        });
    fs.writeFileSync(
      path.join(root, 'registry.json'),
      JSON.stringify(registry)
    );
    fs.writeFileSync(
      path.join(root, 'composition.yaml'),
      yaml.dump({
        enabledServices: ['authentication', 'profile', 'permissions'],
      })
    );
    const services = {
      postgres: {
        image: 'postgres:17',
        pull_policy: 'never',
        environment: { POSTGRES_PASSWORD: secret },
        volumes: ['database:/var/lib/postgresql/data'],
        healthcheck: {
          test: ['CMD-SHELL', 'pg_isready -U postgres'],
          interval: '2s',
          timeout: '2s',
          retries: 30,
        },
      },
      redis: { image: 'redis:7-alpine', pull_policy: 'never' },
    };
    services['db-setup'] = {
      image: 'e2e-db-setup:latest',
      pull_policy: 'never',
      working_dir: '/workspace',
      volumes: [repo + ':/workspace:ro'],
      environment: {
        POSTGRES_HOST: 'postgres',
        POSTGRES_USER: 'postgres',
        POSTGRES_PASSWORD: secret,
        ADDITIONAL_DBS: 'ot_authentication,ot_profile,ot_permissions',
      },
      depends_on: { postgres: { condition: 'service_healthy' } },
      command: ['sh', './scripts/setup-and-migrate.sh'],
    };
    for (const [name, inside, db] of [
      ['authentication', 3001, 'ot_authentication'],
      ['profile', 3002, 'ot_profile'],
      ['permissions', 3012, 'ot_permissions'],
      ['gateway', 3000, 'ot_profile'],
      ['owner-console', 4000, null],
    ]) {
      const source = original[name];
      const env = Object.fromEntries(
        Object.entries(source.environment || {})
          .filter(
            ([k]) =>
              ![
                'CLIENT_ID',
                'CLIENT_SECRET',
                'AUTHORIZATION_ENDPOINT',
                'TOKEN_ENDPOINT',
                'USER_INFO_ENDPOINT',
              ].some((part) => k.includes(part))
          )
          .map(([k, v]) => [k, String(v)])
      );
      Object.assign(env, {
        POSTGRES_HOST: 'postgres',
        POSTGRES_PORT: '5432',
        POSTGRES_USER: 'postgres',
        POSTGRES_PASSWORD: secret,
        DATABASE_HOST: 'postgres',
        DATABASE_PORT: '5432',
        DATABASE_USER: 'postgres',
        DATABASE_PASSWORD: secret,
        JWT_SECRET: jwt,
        OT_RUN_MIGRATIONS_ON_START: 'false',
        SERVICE_PROFILE_HOST: 'profile',
        SERVICE_PERMISSIONS_HOST: 'permissions',
        SERVICE_AUTHENTICATION_HOST: 'authentication',
        AUTHENTICATION_HOST: 'authentication',
        PROFILE_HOST: 'profile',
        PERMISSIONS_HOST: 'permissions',
        REDIS_HOST: 'redis',
      });
      if (db) Object.assign(env, { POSTGRES_DB: db, DATABASE_NAME: db });
      const volumes = [];
      if (name === 'gateway') {
        Object.assign(env, {
          GATEWAY_COMPOSITION_PATH: '/fixture/composition.yaml',
          APP_REGISTRY_PATH: '/fixture/registry.json',
          OAUTH_STATE_SECRET: crypto.randomBytes(32).toString('hex'),
          CORS_ALLOWED_ORIGINS: 'http://127.0.0.1:' + ports['owner-console'],
        });
        volumes.push(
          root + '/registry.json:/fixture/registry.json:ro',
          root + '/composition.yaml:/fixture/composition.yaml:ro'
        );
      }
      if (name === 'owner-console')
        Object.assign(env, {
          GATEWAY_URL: 'http://gateway:3000',
          ADMIN_API_URL: 'http://host.docker.internal:' + ports['admin-api'],
        });
      const deps =
        name === 'gateway'
          ? {
              authentication: { condition: 'service_started' },
              profile: { condition: 'service_started' },
              permissions: { condition: 'service_started' },
            }
          : name === 'owner-console'
          ? { gateway: { condition: 'service_started' } }
          : { 'db-setup': { condition: 'service_completed_successfully' } };
      // Allow a local provisioning trial without retagging or replacing any
      // release images. Bind only built output and runtime dependencies.
      if (localBuilds) {
        volumes.push(
          repo + '/dist/apps/' + name + ':/app:ro',
          repo + '/node_modules:/node_modules:ro'
        );
        Object.assign(env, { NODE_ENV: 'production', PORT: String(inside) });
      }
      services[name] = {
        ...(localBuilds
          ? {
              image: 'node:24-bookworm-slim',
              working_dir: '/app',
              command: [
                'node',
                name === 'owner-console' ? 'server/server.mjs' : 'main.js',
              ],
            }
          : {
              image: source.image.replace('${E2E_IMAGE_TAG:-latest}', 'latest'),
            }),
        pull_policy: 'never',
        environment: env,
        depends_on: deps,
        ports: ['127.0.0.1:' + ports[name] + ':' + inside],
        volumes,
        extra_hosts: ['host.docker.internal:host-gateway'],
      };
    }
    fs.writeFileSync(
      compose,
      yaml.dump({ name: project, services, volumes: { database: {} } }),
      { mode: 0o600 }
    );
    const common = {
      SETUP_WORKSPACE_ROOT: root,
      ADMIN_API_WORKSPACE_ROOT: root,
      ADMIN_API_DEPLOYMENT_PATH: path.join(
        root,
        'ops/deployments/production.yaml'
      ),
      ADMIN_API_SECRETS_PATH: path.join(root, '.secrets'),
      SETUP_CONSOLE_ADMIN_API_URL: 'http://127.0.0.1:' + ports['admin-api'],
      ADMIN_API_PORT: String(ports['admin-api']),
      AUTHENTICATION_HOST: '127.0.0.1',
      AUTHENTICATION_PORT: String(ports.authentication),
      PROFILE_HOST: '127.0.0.1',
      PROFILE_PORT: String(ports.profile),
      PERMISSIONS_HOST: '127.0.0.1',
      PERMISSIONS_PORT: String(ports.permissions),
      ADMIN_API_GATEWAY_URL: 'http://127.0.0.1:' + ports.gateway,
      ADMIN_API_JWT_SECRET: jwt,
    };
    start('dist/apps/admin-api/main.js', common);
    start('dist/apps/setup-console/server/server.mjs', {
      ...common,
      PORT: String(ports['setup-console']),
      SETUP_CONSOLE_ENABLED: 'true',
      SETUP_CONSOLE_ACCESS_TOKEN: access,
      SETUP_CONSOLE_COMPILER_PATH: path.resolve(
        process.env.SETUP_CONSOLE_COMPILER_PATH ||
          '.runtime-artifacts/installer-gaps/admin-env'
      ),
    });
    await ready(base + '/api/setup/status', auth);
    await ready(
      'http://127.0.0.1:' + ports['admin-api'] + '/api/bootstrap/status'
    );
    const selected = [
      'authentication',
      'profile',
      'permissions',
      'gateway',
      'owner-console',
    ];
    const config = {
      version: 'v1alpha1',
      environment: {
        name: 'production',
        namespace: project,
        targets: ['compose'],
        composeMode: 'image',
        provider: 'local',
        imageOwner: 'cjrutherford',
        defaultTag: 'latest',
        infra: ['postgres', 'redis'],
        capabilities: [],
        services: selected,
      },
      gateway: {
        publicUrl: 'http://127.0.0.1:' + ports.gateway,
        publicWsUrl: 'ws://127.0.0.1:' + ports.gateway,
        internalUrl: 'http://gateway:3000',
        internalWsUrl: 'ws://gateway:3300',
      },
      services: selected.map((serviceId) => ({ serviceId, enabled: true })),
      apps: [],
      oauth: { enabled: false, bridgeAppId: 'owner-console', providers: {} },
    };
    assert.equal((await request('/state', 'PUT', config)).data.success, true);
    assert.equal(
      (
        await request('/secrets', 'PUT', {
          POSTGRES_PASSWORD: secret,
          JWT_SECRET: jwt,
        })
      ).data.success,
      true
    );
    const validation = await request('/validate', 'POST', {});
    assert.equal(
      validation.data.valid,
      true,
      redact(JSON.stringify(validation.data))
    );
    record('default_local_configuration_validates');
    const built = await request('/build', 'POST', {});
    assert.equal(built.data.success, true, redact(built.data.message));
    record('actual_compiler_generates_local_artifacts');
    const infra = await request('/infra', 'POST', {});
    assert.equal(infra.data.success, true, redact(infra.data.message));
    record('installer_provisions_fresh_core_and_migrations');
    // The newly migrated permissions database must not have been pre-seeded.
    assert.equal(
      docker([
        'exec',
        '-T',
        'postgres',
        'psql',
        '-U',
        'postgres',
        '-d',
        'ot_permissions',
        '-Atc',
        'SELECT count(*) FROM role',
      ]).trim(),
      '0'
    );
    record('fresh_permissions_database_has_no_preseeded_roles');
    await request('/save-operator', 'POST', {
      name: 'Fresh Test Operator',
      email,
      password,
    });
    const denied = await request('/activate', 'POST', {});
    assert.equal(denied.status, 500);
    assert.equal(fs.existsSync(path.join(root, '.setup-complete')), false);
    assert.equal(
      docker([
        'exec',
        '-T',
        'postgres',
        'psql',
        '-U',
        'postgres',
        '-d',
        'ot_authentication',
        '-Atc',
        'SELECT count(*) FROM user_entity',
      ]).trim(),
      '0'
    );
    record('missing_seed_blocks_activation_before_account_creation');
    const db = await request('/db', 'POST', {});
    assert.equal(db.data.success, true, redact(db.data.message));
    record('installer_runs_migrations_and_canonical_permission_seed');
    const deployed = await request('/deploy', 'POST', {});
    assert.equal(deployed.data.success, true, redact(deployed.data.message));
    record('installer_deploys_selected_cached_services');
    const activated = await request('/activate', 'POST', {});
    assert.equal(
      activated.data.activated,
      true,
      redact(JSON.stringify(activated.data))
    );
    assert.equal(fs.existsSync(path.join(root, '.setup-operator.json')), false);
    assert.ok(fs.existsSync(path.join(root, '.setup-complete')));
    record('new_operator_created_and_setup_activated_without_manual_recovery');
    const origin = 'http://127.0.0.1:' + ports['owner-console'];
    const headers = {
      'content-type': 'application/json',
      'x-ot-appscope': 'owner-console',
      'x-ot-app-id': 'owner-console',
      'x-ot-session-mode': 'cookie',
      origin,
    };
    const login = await fetch(
      'http://127.0.0.1:' + ports.gateway + '/api/authentication/login',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ email, password }),
        signal: AbortSignal.timeout(15000),
      }
    );
    assert.ok(login.ok, 'Owner login HTTP ' + login.status);
    const cookies = login.headers
      .getSetCookie()
      .map((c) => c.split(';')[0])
      .join('; ');
    assert.ok(cookies);
    record('fresh_operator_login_issues_session');
    let profileId;
    for (const [label, port, hasCookie] of [
      ['gateway_authenticated', ports.gateway, true],
      ['console_proxy_authenticated', ports['owner-console'], true],
      ['anonymous_denied', ports.gateway, false],
    ]) {
      const res = await fetch(
        'http://127.0.0.1:' + port + '/api/authentication/session',
        {
          headers: { ...headers, ...(hasCookie ? { cookie: cookies } : {}) },
          signal: AbortSignal.timeout(15000),
        }
      );
      if (hasCookie) {
        assert.equal(res.status, 200);
        const body = await res.json();
        assert.ok(body.data.userId && body.data.profileId);
        profileId = body.data.profileId;
      } else assert.equal(res.status, 401);
      record(label);
    }
    const readback = {};
    for (const db of ['ot_authentication', 'ot_profile', 'ot_permissions'])
      readback[db] = docker([
        'exec',
        '-T',
        'postgres',
        'psql',
        '-U',
        'postgres',
        '-d',
        db,
        '-Atc',
        'SELECT count(*) FROM migrations',
      ]).trim();
    readback.owner_roles = docker([
      'exec',
      '-T',
      'postgres',
      'psql',
      '-U',
      'postgres',
      '-d',
      'ot_permissions',
      '-Atc',
      'SELECT r.name,count(*) FROM role_assignment a JOIN role r ON r.id=a."roleId" GROUP BY r.name ORDER BY r.name',
    ]).trim();
    fs.writeFileSync(
      path.join(evidence, 'database-readback.json'),
      JSON.stringify(readback, null, 2)
    );
    if (process.env.OWNER_CONSOLE_TRIAL === 'true') {
      await require('./owner-console.cjs')({
        docker,
        record,
        origin,
        headers,
        cookies,
        profileId,
      });
    }
    const imageIds = {};
    for (const service of Object.keys(services))
      imageIds[service] = docker(['images', '-q', service]).trim();
    fs.writeFileSync(
      path.join(evidence, 'image-ids.json'),
      JSON.stringify(imageIds, null, 2)
    );
    const hashes = {};
    for (const file of [
      'dist/apps/setup-console/server/server.mjs',
      'dist/apps/admin-api/main.js',
      ...(localBuilds
        ? [
            'gateway',
            'authentication',
            'permissions',
            'profile',
            'owner-console',
          ].map(
            (name) =>
              'dist/apps/' +
              name +
              '/' +
              (name === 'owner-console' ? 'server/server.mjs' : 'main.js')
          )
        : []),
      process.env.SETUP_CONSOLE_COMPILER_PATH ||
        '.runtime-artifacts/installer-gaps/admin-env',
    ]) {
      hashes[file.startsWith('dist/apps/') ? file : path.basename(file)] =
        crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    }
    fs.writeFileSync(
      path.join(evidence, 'artifact-hashes.json'),
      JSON.stringify(hashes, null, 2)
    );
  } catch (error) {
    failed = true;
    const message = redact(error.stack || error.message);
    console.error(message.slice(0, 5000));
    fs.writeFileSync(path.join(evidence, 'failure.log'), message);
    try {
      fs.writeFileSync(
        path.join(evidence, 'container-failure.log'),
        redact(docker(['logs', '--tail', '35']))
      );
    } catch {}
    for (const name of ['main.js.log', 'server.mjs.log']) {
      const logPath = path.join(root, name);
      if (fs.existsSync(logPath))
        fs.writeFileSync(
          path.join(evidence, name),
          redact(fs.readFileSync(logPath, 'utf8'))
        );
    }
    process.exitCode = 1;
  } finally {
    for (const child of children)
      if (child.exitCode === null) child.kill('SIGTERM');
    try {
      docker(['down', '--volumes', '--remove-orphans']);
      const remaining = execFileSync(
        'docker',
        [
          'ps',
          '-aq',
          '--filter',
          'label=com.docker.compose.project=' + project,
        ],
        { encoding: 'utf8', timeout: 5000 }
      ).trim();
      assert.equal(remaining, '');
      record('private_stack_and_credentials_cleaned');
    } catch (error) {
      failed = true;
      process.exitCode = 1;
      console.error('Fixture cleanup failed: ' + redact(error.message));
    }
    fs.rmSync(root, { recursive: true, force: true });
    fs.writeFileSync(
      path.join(evidence, 'outcome.json'),
      JSON.stringify(
        { passed: !failed, project, cleanup_complete: !fs.existsSync(root) },
        null,
        2
      )
    );
  }
})().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

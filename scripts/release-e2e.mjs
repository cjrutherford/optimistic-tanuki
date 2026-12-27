// Run after the ordinary suite, on its disposable stack. No live credentials.
import { verifyReleaseReport } from './verify-release-report.mjs';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { listE2eTargets } from './e2e-environment-manifest.mjs';

const suites = {
  'client-interface-e2e': {
    project: 'chromium-desktop',
    files: {
      'rr04-privacy-live': 9,
      'rr04-i03-acceptance': 3,
      'rr04-i03-expanded-acceptance': 9,
      'rr04-i03-socket-block': 1,
      'rr05-core-live': 12,
      'rr08-safety-live': 4,
      'rr08-a02-live': 1,
    },
    env: {
      RR04_LIVE_STACK: 'true',
      RR08_A02_LIVE: 'true',
      RR05_LIVE_STACK: 'true',
      RR08_SAFETY_LIVE: 'true',
      RR10_I03_LIVE_STACK: 'true',
      RR10_I03_CHAT_DB_PORT: process.env.E2E_DB_PORT || '5439',
      RR10_I03_CHAT_DB_PASSWORD: 'postgres',
    },
  },
  'local-hub-e2e': {
    project: 'chromium',
    files: {
      'auth-lifecycle-live': 3,
      map: 3,
      'rr08-classified-safety-live': 1,
      'rr06-live-stack': 2,
      'rr08-live-stack': 1,
    },
    env: {
      RR03_LIVE_STACK: 'true',
      LOCAL_HUB_AUTH_ORIGIN: 'http://localhost:8087',
      RR06_LIVE_STACK: 'true',
      RR10_I03_LIVE_STACK: 'true',
      RR10_I03_CHAT_DB_PORT: process.env.E2E_DB_PORT || '5439',
      RR10_I03_CHAT_DB_PASSWORD: 'postgres',
      RR08_SAFETY_LIVE: 'true',
      RR08_LIVE_STACK: 'true',
    },
  },
  'forgeofwill-e2e': {
    project: 'chromium',
    files: { 'password-recovery': 1, 'forum-access': 1 },
    grep: 'Forge password recovery|Forge email-verified accounts',
    env: {
      FORGE_TEST_MAILBOX: 'http://127.0.0.1:18025',
      FORGE_TEST_REQUIRE_VERIFICATION: 'true',
    },
  },
};
const target = process.argv[2];
const lifecycle =
  target === 'forgeofwill-e2e' && process.argv[3] === 'lifecycle';
const suite = lifecycle
  ? {
      project: 'chromium',
      files: { 'account-lifecycle': 1 },
      env: { FORGE_ACCOUNT_LIFECYCLE: 'true' },
    }
  : suites[target];
const stack = process.env.E2E_COMPOSE_PROJECT;
if (!suite || !/^ot-e2e-(ci|local)-[a-z0-9-]+$/.test(stack || ''))
  throw Error('Disposable E2E project required');
const entry = listE2eTargets('ui').find((x) => x.nx.project === target);
const run = (cmd, args, env = process.env) => {
  const result = spawnSync(cmd, args, { stdio: 'inherit', env });
  if (result.status !== 0) throw Error(cmd + ' failed');
};
if (target === 'forgeofwill-e2e' && !lifecycle) {
  const compose = [
    'compose',
    '-p',
    stack,
    '-f',
    'e2e/docker-compose.e2e-stack.yaml',
    '-f',
    'e2e/docker-compose.release-mail.yaml',
  ];
  run('docker', [
    ...compose,
    'up',
    '-d',
    '--no-deps',
    '--wait',
    'mailpit',
    'authentication',
  ]);
}
const diagnostics = process.env.RELEASE_E2E_DIAGNOSTICS;
if (diagnostics) mkdirSync(diagnostics, { recursive: true, mode: 0o700 });
const dir = mkdtempSync(join(diagnostics || tmpdir(), target + '-'));
try {
  const output = join(dir, 'report.json');
  const grep =
    suite.grep || '(' + Object.keys(suite.files).join('|') + ')\\.spec\\.ts';
  const result = spawnSync(
    'pnpm',
    [
      'exec',
      'nx',
      'run',
      target + ':e2e:ci',
      '--skip-nx-cache',
      '--',
      '--project=' + suite.project,
      '--grep=' + grep,
      '--workers=1',
      '--retries=0',
      '--reporter=json',
    ],
    {
      stdio: 'inherit',
      env: {
        ...process.env,
        ...suite.env,
        CI: 'true',
        SKIP_SETUP: 'true',
        PLAYWRIGHT_JSON_OUTPUT_NAME: output,
        BASE_URL: lifecycle
          ? 'http://forgeofwill.localhost:8081'
          : target === 'local-hub-e2e'
          ? 'http://localhost:8087'
          : entry.baseUrl,
        NX_DAEMON: 'false',
        NX_ISOLATE_PLUGINS: 'false',
      },
    }
  );
  const report = JSON.parse(readFileSync(output, 'utf8'));
  const counts = verifyReleaseReport(report, suite.files);
  if (result.status !== 0) throw Error('Release test process failed');
  console.log('Verified release tests', counts);
} finally {
  if (!diagnostics) rmSync(dir, { recursive: true, force: true });
}
